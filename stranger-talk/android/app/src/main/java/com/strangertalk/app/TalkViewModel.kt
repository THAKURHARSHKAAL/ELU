package com.strangertalk.app

import android.app.Application
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider.AndroidViewModelFactory.Companion.APPLICATION_KEY
import androidx.lifecycle.viewModelScope
import androidx.lifecycle.viewmodel.initializer
import androidx.lifecycle.viewmodel.viewModelFactory
import com.strangertalk.app.call.CallEngine
import com.strangertalk.app.call.CallService
import com.strangertalk.app.call.CallSpec
import com.strangertalk.app.call.CallStatus
import com.strangertalk.app.call.VoiceCall
import com.strangertalk.app.data.ANYWHERE
import com.strangertalk.app.data.Backend
import com.strangertalk.app.data.Card
import com.strangertalk.app.data.Message
import com.strangertalk.app.data.Mode
import com.strangertalk.app.data.NotAllowed
import com.strangertalk.app.data.ReportReason
import com.strangertalk.app.data.VoiceState
import com.strangertalk.app.data.detectCountry
import com.strangertalk.app.data.emojis
import com.strangertalk.app.data.randomName
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.onStart
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

private const val SEARCH_INTERVAL_MS = 8_000L
private const val BEAT_INTERVAL_MS = 20_000L
private const val LOST_AFTER_MS = 70_000L

enum class Screen { LOADING, OFFLINE, SIGN_IN, PROFILE, HOME, SEARCHING, TALK, LOCKED_OUT }

data class Talk(
    val sessionId: String,
    val role: String,
    val mode: Mode,
    val partner: Card,
    val voice: VoiceState = VoiceState.OFF,
    val voiceAskedByMe: Boolean = false,
    val callStatus: CallStatus? = null,
    val callStartedAt: Long? = null,
    val muted: Boolean = false,
    val speaker: Boolean = false,
    val messages: List<Message> = emptyList(),
    val end: End? = null,
    val reported: Boolean = false,
)

enum class End { BY_ME, BY_THEM, LOST }

data class UiState(
    val screen: Screen = Screen.LOADING,
    val draft: Card? = null,
    val profile: Card? = null,
    val mode: Mode = Mode.VOICE,
    val want: String = ANYWHERE,
    val talk: Talk? = null,
    val lockedOut: NotAllowed? = null,
    val busy: Boolean = false,
    val notice: String? = null,
)

class TalkViewModel(
    private val app: Application,
    private val backend: Backend,
    private val newCall: (CallSpec) -> CallEngine = { VoiceCall(app, backend, it) },
) : ViewModel() {
    private val _state = MutableStateFlow(UiState())
    val state: StateFlow<UiState> = _state

    val webBase get() = backend.webBase

    /** Outlives the screen, so that closing the app still tells the server we left. */
    private val farewell: CoroutineScope = MainScope()
    private var searchJob: Job? = null
    private var leaving: Job? = null
    private var talkJob: Job? = null
    private var engine: CallEngine? = null
    private var engineCall = 0

    init { load() }

    // ---------- account ----------

    fun load() {
        _state.value = UiState()
        if (backend.uid == null) {
            _state.update { it.copy(screen = Screen.SIGN_IN) }
            return
        }
        viewModelScope.launch {
            try {
                backend.leave() // drop anything left over from last time
                val profile = backend.myProfile()
                if (profile == null) editProfile() else _state.update { it.copy(screen = Screen.HOME, profile = profile) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w("Talk", "Could not load", e)
                _state.update { it.copy(screen = Screen.OFFLINE) }
            }
        }
    }

    fun signIn(getGoogleToken: suspend () -> String?) = attempt("Sign-in didn't work. Please try again.") {
        val token = getGoogleToken() ?: return@attempt
        backend.signIn(token)
        load()
    }

    fun signOut() {
        backend.signOut()
        load()
    }

    fun deleteAccount() = attempt("Your account could not be deleted. Please try again.") {
        backend.deleteAccount()
        load()
        notice("Your account and profile are deleted.")
    }

    // ---------- profile ----------

    fun editProfile() = _state.update {
        it.copy(
            screen = Screen.PROFILE,
            draft = it.profile ?: Card(randomName(), emojis.random(), 0, detectCountry(app)),
        )
    }

    fun changeDraft(card: Card) = _state.update { it.copy(draft = card) }

    fun cancelEdit() = _state.update { it.copy(screen = Screen.HOME, draft = null) }

    fun saveProfile() = attempt("Your profile could not be saved. Please try again.") {
        val draft = _state.value.draft ?: return@attempt
        backend.saveProfile(draft)
        _state.update { it.copy(screen = Screen.HOME, profile = draft, draft = null) }
    }

    // ---------- searching ----------

    fun want(country: String) = _state.update { it.copy(want = country) }

    fun search(mode: Mode) {
        searchJob?.cancel()
        talkJob?.cancel()
        closeCall()
        val previous = _state.value.talk
        _state.update { it.copy(screen = Screen.SEARCHING, mode = mode, talk = null) }
        searchJob = viewModelScope.launch {
            try {
                leaving?.join() // or it could undo the search we're about to start
                if (previous != null && previous.end == null) backend.leave()
                openTalk(findSomeone(mode))
            } catch (e: CancellationException) {
                throw e
            } catch (e: NotAllowed) {
                lockOut(e)
            } catch (e: Exception) {
                Log.w("Talk", "Search failed", e)
                _state.update { it.copy(screen = Screen.HOME, talk = null) }
                notice("Couldn't reach the server. Check your connection.")
            }
        }
    }

    private suspend fun findSomeone(mode: Mode): String {
        val want = _state.value.want
        ask(mode, want)?.let { return it }
        // Waiting now: either someone picks us, or one of our own retries finds someone.
        return coroutineScope {
            val found = MutableStateFlow<String?>(null)
            val watching = launch { backend.matches().collect { found.value = it } }
            val asking = launch {
                var failures = 0
                while (true) {
                    delay(SEARCH_INTERVAL_MS)
                    try {
                        ask(mode, want)?.let { found.value = it }
                        failures = 0
                    } catch (e: CancellationException) {
                        throw e
                    } catch (e: NotAllowed) {
                        throw e
                    } catch (e: Exception) {
                        if (++failures == 3) throw e // a short network drop shouldn't end the search
                    }
                }
            }
            found.first { it != null }!!.also { watching.cancel(); asking.cancel() }
        }
    }

    /** Always waits for the answer, so that a cancelled search can't rejoin the queue after we left it. */
    private suspend fun ask(mode: Mode, want: String) = withContext(NonCancellable) { backend.findMatch(mode, want) }

    fun cancelSearch() {
        searchJob?.cancel()
        _state.update { it.copy(screen = Screen.HOME) }
        leaveQuietly()
    }

    // ---------- talking ----------

    private suspend fun openTalk(sid: String) {
        val role = backend.myRole(sid)
        val session = backend.session(sid).first()
        _state.update { it.copy(screen = Screen.TALK, talk = Talk(sid, role, session.mode, session.other(role))) }
        talkJob = viewModelScope.launch { follow(sid, role) }
    }

    private suspend fun follow(sid: String, role: String) = coroutineScope {
        launch { guarded { backend.messages(sid).collect { list -> talk { it.copy(messages = list) } } } }
        launch {
            while (true) {
                guarded { backend.beat(sid, role) }
                delay(BEAT_INTERVAL_MS)
            }
        }
        launch {
            guarded {
                backend.beats(sid, if (role == "a") "b" else "a").onStart { emit(Unit) }.collectLatest {
                    delay(LOST_AFTER_MS)
                    end(End.LOST)
                    leaveQuietly()
                }
            }
        }
        guarded {
            backend.session(sid).collect { session ->
                if (!session.active) {
                    end(if (session.endedBy == role) End.BY_ME else End.BY_THEM)
                    return@collect
                }
                val voice = session.voice
                talk { it.copy(voice = voice.state, voiceAskedByMe = voice.requestedBy == role) }
                if (voice.state != VoiceState.ON) closeCall()
                else if (engine == null || engineCall != voice.call) openCall(CallSpec(sid, role, voice.call))
            }
        }
    }

    private fun end(how: End) {
        closeCall()
        talk { it.copy(end = it.end ?: how, voice = VoiceState.OFF) }
        talkJob?.cancel()
    }

    /** Ends the conversation but stays on it, so it can still be reported. */
    fun endTalk() {
        end(End.BY_ME)
        leaveQuietly()
    }

    fun goHome() {
        if (_state.value.talk?.end == null) endTalk()
        _state.update { it.copy(screen = Screen.HOME, talk = null) }
    }

    fun send(text: String) {
        val talk = _state.value.talk ?: return
        val trimmed = text.trim().take(500)
        if (trimmed.isEmpty() || talk.end != null) return
        viewModelScope.launch { guarded { backend.send(talk.sessionId, talk.role, trimmed) } }
    }

    fun block() = attempt("Blocking didn't work. Please try again.") {
        val talk = _state.value.talk ?: return@attempt
        backend.block(talk.sessionId)
        goHome()
        notice("Blocked. You won't be matched with them again.")
    }

    fun report(reason: ReportReason, details: String) = attempt("The report didn't go through. Please try again.") {
        val talk = _state.value.talk ?: return@attempt
        backend.report(talk.sessionId, reason, details)
        end(End.BY_ME)
        talk { it.copy(reported = true) }
        notice("Thanks. We'll look into it, and you won't be matched with them again.")
    }

    // ---------- voice ----------

    fun askForVoice() = voice("request")
    fun acceptVoice() = voice("accept")
    fun stopVoice() = voice("stop")

    private fun voice(action: String) = attempt("That didn't work. Please try again.") {
        _state.value.talk?.let { backend.voice(it.sessionId, action) }
    }

    fun toggleMute() = talk { t -> t.copy(muted = !t.muted).also { engine?.setMuted(it.muted) } }
    fun toggleSpeaker() = talk { t -> t.copy(speaker = !t.speaker).also { engine?.setSpeaker(it.speaker) } }

    private fun openCall(spec: CallSpec) {
        closeCall()
        if (!CallService.start(app, onHangUp = ::hangUp)) {
            notice("Voice was turned off because the app wasn't open.")
            hangUp()
            return
        }
        engineCall = spec.call
        engine = newCall(spec).also { call ->
            call.start { status ->
                talk {
                    val startedAt = it.callStartedAt ?: System.currentTimeMillis().takeIf { status == CallStatus.CONNECTED }
                    it.copy(callStatus = status, callStartedAt = startedAt)
                }
            }
        }
    }

    /** Ending the call ends a voice conversation, but takes a chat back to text. */
    fun hangUp() {
        if (_state.value.talk?.mode == Mode.VOICE) endTalk() else stopVoice()
    }

    private fun closeCall() {
        val open = engine ?: return
        engine = null
        open.close()
        CallService.stop(app)
        talk { it.copy(callStatus = null, callStartedAt = null, muted = false, speaker = false) }
    }

    // ---------- plumbing ----------

    fun notice(text: String?) = _state.update { it.copy(notice = text) }

    private fun talk(change: (Talk) -> Talk) = _state.update { it.copy(talk = it.talk?.let(change)) }

    private fun lockOut(e: NotAllowed) = _state.update {
        it.copy(screen = Screen.LOCKED_OUT, lockedOut = e, talk = null, busy = false)
    }

    private fun leaveQuietly() {
        val search = searchJob
        leaving = farewell.launch {
            search?.join()
            guarded { backend.leave() }
        }
    }

    private suspend fun guarded(block: suspend () -> Unit) {
        try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Log.w("Talk", "Ignored", e)
        }
    }

    private fun attempt(failure: String, block: suspend () -> Unit) {
        if (_state.value.busy) return
        _state.update { it.copy(busy = true) }
        viewModelScope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (e: NotAllowed) {
                lockOut(e)
            } catch (e: Exception) {
                Log.w("Talk", failure, e)
                notice(failure)
            } finally {
                _state.update { it.copy(busy = false) }
            }
        }
    }

    override fun onCleared() {
        val s = _state.value
        closeCall()
        if (s.screen == Screen.SEARCHING || (s.talk != null && s.talk.end == null)) leaveQuietly()
    }

    companion object {
        val Factory = viewModelFactory {
            initializer { (this[APPLICATION_KEY] as TalkApp).let { TalkViewModel(it, it.backend) } }
        }
    }
}
