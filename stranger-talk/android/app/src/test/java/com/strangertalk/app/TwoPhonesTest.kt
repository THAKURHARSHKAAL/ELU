package com.strangertalk.app

import android.app.Application
import android.os.Looper
import androidx.lifecycle.ViewModelStore
import androidx.test.core.app.ApplicationProvider
import com.strangertalk.app.call.CallEngine
import com.strangertalk.app.call.CallSpec
import com.strangertalk.app.call.CallStatus
import com.strangertalk.app.data.Backend
import com.strangertalk.app.data.Card
import com.strangertalk.app.data.Mode
import com.strangertalk.app.data.ReportReason
import com.strangertalk.app.data.Signal
import com.strangertalk.app.data.VoiceState
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.functions.FirebaseFunctions
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Assume.assumeTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.net.InetSocketAddress
import java.net.Socket
import java.time.Duration
import java.util.UUID

/**
 * Two copies of the app talking through the Firebase emulators. Only the audio
 * itself is faked. Skipped unless `npm run emulators` is running in backend/.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36], application = Application::class)
class TwoPhonesTest {
    private val app: Application = ApplicationProvider.getApplicationContext()

    private class FakeCall(val spec: CallSpec) : CallEngine {
        var open = true
        lateinit var status: (CallStatus) -> Unit
        override fun start(onStatus: (CallStatus) -> Unit) { status = onStatus; onStatus(CallStatus.CONNECTING) }
        override fun setMuted(muted: Boolean) = Unit
        override fun setSpeaker(on: Boolean) = Unit
        override fun close() { open = false }
    }

    private inner class Phone(country: String) {
        val calls = mutableListOf<FakeCall>()
        val backend: Backend
        val vm: TalkViewModel
        private val store = ViewModelStore()
        val state get() = vm.state.value
        val talk get() = state.talk

        init {
            val firebase = FirebaseApp.initializeApp(
                app,
                FirebaseOptions.Builder().setProjectId("demo-stranger-talk").setApplicationId("1:1:android:1").setApiKey("A00000000000000000000000000000000000000").build(),
                UUID.randomUUID().toString(),
            )
            backend = Backend(
                FirebaseAuth.getInstance(firebase).apply { useEmulator("127.0.0.1", 9099) },
                FirebaseFirestore.getInstance(firebase).apply { useEmulator("127.0.0.1", 8080) },
                FirebaseFunctions.getInstance(firebase).apply { useEmulator("127.0.0.1", 5001) },
            )
            vm = TalkViewModel(app, backend) { FakeCall(it).also(calls::add) }
            store.put("vm", vm)
            waitFor("sign-in") { state.screen == Screen.SIGN_IN }
            val id = UUID.randomUUID()
            vm.signIn { """{"sub":"$id","email":"$id@example.com","email_verified":true}""" }
            waitFor("profile form") { state.screen == Screen.PROFILE && !state.busy }
            vm.changeDraft(Card("Quiet Otter", "🦊", 25, country))
            vm.saveProfile()
            waitFor("home") { state.screen == Screen.HOME && !state.busy }
            vm.want(country) // each test has its own country, so they don't meet each other
        }

        /** What happens when the app is swiped away. */
        fun close() = store.clear()
    }

    @Before fun needsEmulators() = assumeTrue(
        "Firebase emulators are not running",
        runCatching { Socket().use { it.connect(InetSocketAddress("127.0.0.1", 5001), 300) } }.isSuccess,
    )

    private fun waitFor(what: String, condition: () -> Boolean) {
        val deadline = System.currentTimeMillis() + 15_000
        while (!condition()) {
            check(System.currentTimeMillis() < deadline) { "Timed out waiting for: $what" }
            Thread.sleep(20)
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofMillis(20))
        }
    }

    private fun meet(country: String, mode: Mode): Pair<Phone, Phone> {
        val a = Phone(country)
        val b = Phone(country)
        a.vm.search(mode)
        waitFor("a in the queue") { a.state.screen == Screen.SEARCHING }
        b.vm.search(mode)
        waitFor("both connected") { a.talk != null && b.talk != null }
        assertEquals(a.talk!!.sessionId, b.talk!!.sessionId)
        return a to b
    }

    @Test fun chatThenAgreeToVoiceThenBackToText() {
        val (a, b) = meet("QA", Mode.CHAT)
        a.vm.send("  hello  ")
        waitFor("message") { b.talk!!.messages.firstOrNull()?.text == "hello" }
        b.vm.send("hi")
        waitFor("reply") { a.talk!!.messages.map { it.text } == listOf("hi", "hello") }

        a.vm.askForVoice()
        waitFor("request") { b.talk!!.voice == VoiceState.REQUESTED && !b.talk!!.voiceAskedByMe }
        assertTrue(a.calls.isEmpty() && b.calls.isEmpty())
        b.vm.acceptVoice()
        waitFor("call on both phones") { a.calls.size == 1 && b.calls.size == 1 }
        assertEquals(a.calls[0].spec.call, b.calls[0].spec.call)
        assertEquals(setOf("a", "b"), setOf(a.calls[0].spec.role, b.calls[0].spec.role))

        waitFor("idle") { !a.state.busy }
        a.vm.hangUp()
        waitFor("call closed on both") { !a.calls[0].open && !b.calls[0].open }
        assertEquals(null, b.talk!!.end)
        b.vm.send("still here")
        waitFor("text still works") { a.talk!!.messages.first().text == "still here" }
    }

    @Test fun voiceCallSignalsReachTheOtherSideOnceAndHangingUpEndsIt() {
        val (a, b) = meet("QB", Mode.VOICE)
        waitFor("calls") { a.calls.size == 1 && b.calls.size == 1 }
        val spec = a.calls[0].spec
        val received = mutableListOf<Signal>()
        val scope = CoroutineScope(Dispatchers.Main)
        val job = scope.launch { b.backend.signals(spec.sessionId, spec.role, spec.call).collect { received += it } }
        scope.launch {
            a.backend.signal(spec.sessionId, spec.role, spec.call, Signal("offer", "one"))
            a.backend.signal(spec.sessionId, spec.role, spec.call, Signal("ice", "two"))
            a.backend.signal(spec.sessionId, spec.role, spec.call + 1, Signal("offer", "another call"))
            a.backend.signal(spec.sessionId, spec.role, spec.call, Signal("ice", "three"))
        }
        waitFor("signals") { received.size >= 3 }
        assertEquals(listOf("one", "two", "three"), received.map { it.data })
        job.cancel()

        a.calls[0].status(CallStatus.CONNECTED)
        assertTrue(a.talk!!.callStartedAt != null)
        a.vm.hangUp()
        assertEquals(End.BY_ME, a.talk!!.end)
        waitFor("b notices") { b.talk!!.end == End.BY_THEM }
        assertTrue(!b.calls[0].open)
        b.vm.report(ReportReason.HARASSMENT, "")
        waitFor("report after the end") { b.talk!!.reported }
    }

    @Test fun nextAndClosingTheAppBothReleaseTheOtherPerson() {
        val (a, b) = meet("QC", Mode.CHAT)
        repeat(4) {
            val previous = a.talk!!.sessionId
            a.vm.search(Mode.CHAT)
            waitFor("b released") { b.talk?.end == End.BY_THEM }
            val released = System.currentTimeMillis()
            waitFor("a's search to settle") { System.currentTimeMillis() - released > 700 }
            assertEquals("a must not fall back into the old conversation", null, a.talk)
            b.vm.search(Mode.CHAT)
            waitFor("together again") { a.talk != null && b.talk?.sessionId == a.talk!!.sessionId }
            assertTrue(a.talk!!.sessionId != previous)
        }
        a.close()
        waitFor("b released by closing") { b.talk?.end == End.BY_THEM }
    }

    @Test fun cancellingRightAwayLeavesNobodyWaiting() {
        val a = Phone("QD")
        val b = Phone("QD")
        a.vm.search(Mode.CHAT)
        a.vm.cancelSearch() // while the first request is still on its way
        val start = System.currentTimeMillis()
        waitFor("server settled") { System.currentTimeMillis() - start > 1_500 }
        b.vm.search(Mode.CHAT)
        val then = System.currentTimeMillis()
        waitFor("b keeps waiting") { System.currentTimeMillis() - then > 1_500 }
        assertEquals(Screen.SEARCHING, b.state.screen)
        assertEquals(Screen.HOME, a.state.screen)
    }

    @Test fun underageIsLockedOut() {
        val a = Phone("QE")
        a.vm.editProfile()
        a.vm.changeDraft(a.state.draft!!.copy(age = 15))
        a.vm.saveProfile()
        waitFor("locked out") { a.state.screen == Screen.LOCKED_OUT }
        assertTrue(a.state.lockedOut!!.underage)
    }
}
