package com.strangertalk.app

import android.app.Application
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onRoot
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import com.strangertalk.app.call.CallStatus
import com.strangertalk.app.data.ANYWHERE
import com.strangertalk.app.data.Card
import com.strangertalk.app.data.Message
import com.strangertalk.app.data.Mode
import com.strangertalk.app.data.VoiceState
import com.strangertalk.app.ui.HomeScreen
import com.strangertalk.app.ui.ProfileScreen
import com.strangertalk.app.ui.SearchingScreen
import com.strangertalk.app.ui.SignInScreen
import com.strangertalk.app.ui.TalkActions
import com.strangertalk.app.ui.TalkScreen
import com.strangertalk.app.ui.TalkTheme
import com.github.takahirom.roborazzi.captureRoboImage
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

/** Renders each screen; pictures land in build/screens when run with -Pscreenshots. */
@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
@Config(sdk = [36], qualifiers = "w400dp-h860dp-xxhdpi", application = Application::class)
class ScreensTest {
    @get:Rule val compose = createComposeRule()

    private val me = Card("Quiet Otter", "🦊", 24, "IN")
    private val them = Card("Misty Kite", "🐙", 27, "BR")
    private val messages = listOf(
        Message("4", "b", "Ha! Okay, tell me the best street food there"),
        Message("3", "a", "Rainy and I love it. Just made chai"),
        Message("2", "b", "Hello! São Paulo here. How's your evening?"),
        Message("1", "a", "Hi! Where are you calling from?"),
    )
    private val talk = Talk("s", "a", Mode.CHAT, them, messages = messages)

    private fun show(name: String, content: @Composable () -> Unit) {
        compose.setContent { TalkTheme { Surface { Box(Modifier.fillMaxSize()) { content() } } } }
        compose.onRoot().captureRoboImage("build/screens/$name.png")
    }

    @Test fun signIn() = show("1-sign-in") { SignInScreen(false, {}, {}) }
    @Test fun profile() {
        show("2-profile") { ProfileScreen(me, true, false, {}, {}, {}, {}) }
        compose.onNodeWithText("Start talking").assertIsNotEnabled() // until the rules are accepted
    }
    @Test fun home() = show("3-home") { HomeScreen(me, ANYWHERE, {}, {}, {}, {}, {}, {}, {}) }
    @Test fun searching() {
        compose.mainClock.autoAdvance = false
        show("4-searching") { SearchingScreen(me, Mode.VOICE, ANYWHERE, {}) }
    }
    @Test fun call() = show("5-call") {
        TalkScreen(
            talk.copy(
                mode = Mode.VOICE, voice = VoiceState.ON, callStatus = CallStatus.CONNECTED,
                callStartedAt = System.currentTimeMillis() - 83_500, messages = messages.takeLast(2),
            ),
            TalkActions(),
        )
    }
    @Test fun chatWithVoiceRequest() {
        var accepted = 0
        show("6-chat") { TalkScreen(talk.copy(voice = VoiceState.REQUESTED), TalkActions(acceptVoice = { accepted++ })) }
        compose.onNodeWithText("Talk").performClick()
        assertEquals(1, accepted)
    }
    @Test fun ended() = show("7-ended") { TalkScreen(talk.copy(end = End.BY_THEM), TalkActions()) }

    @Test fun sendingClearsTheBox() {
        val sent = mutableListOf<String>()
        compose.setContent { TalkTheme { TalkScreen(talk, TalkActions(send = { sent += it })) } }
        compose.onNodeWithContentDescription("Send").assertIsNotEnabled()
        compose.onNodeWithText("Say something").performTextInput("hello")
        compose.onNodeWithContentDescription("Send").performClick()
        assertEquals(listOf("hello"), sent)
        compose.onNodeWithContentDescription("Send").assertIsNotEnabled()
    }
}
