package com.strangertalk.app.call

enum class CallStatus { CONNECTING, CONNECTED, RECONNECTING, FAILED }

/** One voice connection. [VoiceCall] is the real one; tests use a stand-in. */
interface CallEngine {
    fun start(onStatus: (CallStatus) -> Unit)
    fun setMuted(muted: Boolean)
    fun setSpeaker(on: Boolean)
    fun close()
}

data class CallSpec(val sessionId: String, val role: String, val call: Int)
