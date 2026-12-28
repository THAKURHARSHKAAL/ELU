package com.strangertalk.app.call

import android.content.Context
import android.util.Log
import com.strangertalk.app.data.Backend
import com.strangertalk.app.data.IceServers
import com.strangertalk.app.data.Signal
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.suspendCancellableCoroutine
import org.json.JSONObject
import org.webrtc.AudioSource
import org.webrtc.AudioTrack
import org.webrtc.DataChannel
import org.webrtc.IceCandidate
import org.webrtc.MediaConstraints
import org.webrtc.MediaStream
import org.webrtc.PeerConnection
import org.webrtc.PeerConnectionFactory
import org.webrtc.SdpObserver
import org.webrtc.SessionDescription
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

private const val TAG = "VoiceCall"
private const val CONNECT_TIMEOUT_MS = 30_000L
private const val MAX_RESTARTS = 3

/**
 * Audio over WebRTC. Offers, answers and candidates travel through the
 * session's `signals` collection; role a always makes the offer. Everything
 * here runs on the main thread, and WebRTC's callbacks are moved onto it.
 */
class VoiceCall(private val context: Context, private val backend: Backend, private val spec: CallSpec) : CallEngine {
    private val scope: CoroutineScope = MainScope()
    private val audio = CallAudio(context)
    private val isCaller = spec.role == "a"
    private var factory: PeerConnectionFactory? = null
    private var source: AudioSource? = null
    private var track: AudioTrack? = null
    private var peer: PeerConnection? = null
    private var timeout: Job? = null
    private var pending: MutableList<IceCandidate>? = mutableListOf() // null once the remote side is known
    private var restarts = 0
    private var muted = false
    private var closed = false
    private var onStatus: (CallStatus) -> Unit = {}

    override fun start(onStatus: (CallStatus) -> Unit) {
        this.onStatus = onStatus
        onStatus(CallStatus.CONNECTING)
        armTimeout()
        launchOrFail {
            val servers = backend.iceServers(spec.sessionId)
            audio.start()
            openPeer(servers)
            if (isCaller) sendOffer(restart = false)
            backend.signals(spec.sessionId, if (isCaller) "b" else "a", spec.call).collect(::receive)
        }
    }

    override fun setMuted(muted: Boolean) {
        this.muted = muted
        track?.setEnabled(!muted)
    }

    override fun setSpeaker(on: Boolean) = audio.setSpeaker(on)

    override fun close() {
        if (closed) return
        closed = true
        scope.cancel()
        peer?.dispose()
        track?.dispose()
        source?.dispose()
        factory?.dispose()
        audio.stop()
    }

    private fun openPeer(ice: IceServers) {
        PeerConnectionFactory.initialize(
            PeerConnectionFactory.InitializationOptions.builder(context.applicationContext).createInitializationOptions(),
        )
        val factory = PeerConnectionFactory.builder().createPeerConnectionFactory().also { this.factory = it }
        val config = PeerConnection.RTCConfiguration(
            ice.servers.map {
                PeerConnection.IceServer.builder(it.urls).setUsername(it.username).setPassword(it.credential)
                    .createIceServer()
            },
        ).apply {
            sdpSemantics = PeerConnection.SdpSemantics.UNIFIED_PLAN
            continualGatheringPolicy = PeerConnection.ContinualGatheringPolicy.GATHER_CONTINUALLY
            // Relay only: a direct connection would reveal each person's IP address to the other.
            if (ice.relayOnly) iceTransportsType = PeerConnection.IceTransportsType.RELAY
        }
        val peer = checkNotNull(factory.createPeerConnection(config, observer)).also { this.peer = it }
        val source = factory.createAudioSource(MediaConstraints()).also { this.source = it }
        val track = factory.createAudioTrack("voice", source).also { this.track = it }
        track.setEnabled(!muted)
        peer.addTrack(track)
    }

    private suspend fun sendOffer(restart: Boolean) {
        val peer = peer ?: return
        val constraints = MediaConstraints()
        if (restart) constraints.mandatory.add(MediaConstraints.KeyValuePair("IceRestart", "true"))
        val offer = describe { peer.createOffer(it, constraints) }
        settle { peer.setLocalDescription(it, offer) }
        send("offer", offer.description)
    }

    private suspend fun receive(signal: Signal) {
        val peer = peer ?: return
        when (signal.type) {
            "offer" -> if (!isCaller) {
                settle { peer.setRemoteDescription(it, SessionDescription(SessionDescription.Type.OFFER, signal.data)) }
                flushCandidates()
                val answer = describe { peer.createAnswer(it, MediaConstraints()) }
                settle { peer.setLocalDescription(it, answer) }
                send("answer", answer.description)
            }
            "answer" -> if (isCaller && peer.signalingState() == PeerConnection.SignalingState.HAVE_LOCAL_OFFER) {
                settle { peer.setRemoteDescription(it, SessionDescription(SessionDescription.Type.ANSWER, signal.data)) }
                flushCandidates()
            }
            "ice" -> {
                val json = JSONObject(signal.data)
                val candidate = IceCandidate(json.getString("mid"), json.getInt("line"), json.getString("sdp"))
                pending?.add(candidate) ?: peer.addIceCandidate(candidate)
            }
        }
    }

    private fun flushCandidates() {
        pending?.forEach { peer?.addIceCandidate(it) }
        pending = null
    }

    private suspend fun send(type: String, data: String) =
        backend.signal(spec.sessionId, spec.role, spec.call, Signal(type, data))

    private fun onConnection(state: PeerConnection.PeerConnectionState) {
        when (state) {
            PeerConnection.PeerConnectionState.CONNECTED -> {
                timeout?.cancel()
                restarts = 0
                onStatus(CallStatus.CONNECTED)
            }
            PeerConnection.PeerConnectionState.DISCONNECTED -> {
                onStatus(CallStatus.RECONNECTING)
                armTimeout()
            }
            PeerConnection.PeerConnectionState.FAILED -> {
                onStatus(CallStatus.RECONNECTING)
                if (timeout?.isActive != true) armTimeout()
                if (isCaller && restarts++ < MAX_RESTARTS) launchOrFail { sendOffer(restart = true) }
            }
            else -> Unit
        }
    }

    private fun armTimeout() {
        timeout?.cancel()
        timeout = scope.launch {
            delay(CONNECT_TIMEOUT_MS)
            onStatus(CallStatus.FAILED)
        }
    }

    private fun launchOrFail(block: suspend () -> Unit) = scope.launch {
        try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w(TAG, "Call failed", e)
            onStatus(CallStatus.FAILED)
        }
    }

    private val observer = object : PeerConnection.Observer {
        override fun onIceCandidate(candidate: IceCandidate) {
            val json = JSONObject()
                .put("mid", candidate.sdpMid).put("line", candidate.sdpMLineIndex).put("sdp", candidate.sdp)
            launchOrFail { send("ice", json.toString()) }
        }
        override fun onConnectionChange(newState: PeerConnection.PeerConnectionState) {
            scope.launch { onConnection(newState) }
        }
        override fun onSignalingChange(state: PeerConnection.SignalingState?) = Unit
        override fun onIceConnectionChange(state: PeerConnection.IceConnectionState?) = Unit
        override fun onIceConnectionReceivingChange(receiving: Boolean) = Unit
        override fun onIceGatheringChange(state: PeerConnection.IceGatheringState?) = Unit
        override fun onIceCandidatesRemoved(candidates: Array<out IceCandidate>?) = Unit
        override fun onAddStream(stream: MediaStream?) = Unit
        override fun onRemoveStream(stream: MediaStream?) = Unit
        override fun onDataChannel(channel: DataChannel?) = Unit
        override fun onRenegotiationNeeded() = Unit
    }

    private suspend fun describe(block: (SdpObserver) -> Unit): SessionDescription =
        checkNotNull(sdp(block))

    private suspend fun settle(block: (SdpObserver) -> Unit) { sdp(block) }

    private suspend fun sdp(block: (SdpObserver) -> Unit): SessionDescription? = suspendCancellableCoroutine { cont ->
        block(object : SdpObserver {
            override fun onCreateSuccess(description: SessionDescription) = cont.resume(description)
            override fun onSetSuccess() = cont.resume(null)
            override fun onCreateFailure(error: String?) = cont.resumeWithException(IllegalStateException(error))
            override fun onSetFailure(error: String?) = cont.resumeWithException(IllegalStateException(error))
        })
    }
}
