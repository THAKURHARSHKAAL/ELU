package com.strangertalk.app

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioManager
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.SystemBarStyle
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.core.content.ContextCompat
import androidx.core.net.toUri
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.strangertalk.app.data.Mode
import com.strangertalk.app.ui.HomeScreen
import com.strangertalk.app.ui.LockedOutScreen
import com.strangertalk.app.ui.OfflineScreen
import com.strangertalk.app.ui.ProfileScreen
import com.strangertalk.app.ui.SearchingScreen
import com.strangertalk.app.ui.SignInScreen
import com.strangertalk.app.ui.TalkActions
import com.strangertalk.app.ui.TalkScreen
import com.strangertalk.app.ui.TalkTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val bars = SystemBarStyle.dark(android.graphics.Color.TRANSPARENT)
        enableEdgeToEdge(bars, bars)
        volumeControlStream = AudioManager.STREAM_VOICE_CALL
        setContent { TalkTheme { App(viewModel(factory = TalkViewModel.Factory), this) } }
    }

    fun open(url: String) = runCatching { startActivity(Intent(Intent.ACTION_VIEW, url.toUri())) }
}

@Composable
private fun App(vm: TalkViewModel, activity: MainActivity) {
    val state by vm.state.collectAsStateWithLifecycle()
    val snackbar = remember { SnackbarHostState() }
    val withMicrophone = rememberMicrophoneGate { vm.notice("Voice calls need the microphone. You can allow it in Settings.") }

    LaunchedEffect(state.notice) {
        state.notice?.let { vm.notice(null); snackbar.showSnackbar(it) }
    }

    val search = { mode: Mode ->
        if (mode == Mode.VOICE) withMicrophone { vm.search(mode) } else vm.search(mode)
    }
    val rules = { activity.open("${vm.webBase}/rules.html"); Unit }
    val privacy = { activity.open("${vm.webBase}/privacy.html"); Unit }

    Scaffold(snackbarHost = { SnackbarHost(snackbar) }) { insets ->
        Box(Modifier.fillMaxSize().padding(insets).consumeWindowInsets(insets).imePadding()) {
            when (state.screen) {
                Screen.LOADING -> CircularProgressIndicator(Modifier.align(Alignment.Center))
                Screen.OFFLINE -> OfflineScreen(vm::load)
                Screen.SIGN_IN -> SignInScreen(state.busy, { vm.signIn { googleToken(activity) } }, privacy)
                Screen.PROFILE -> state.draft?.let { draft ->
                    val isNew = state.profile == null
                    if (!isNew) BackHandler(onBack = vm::cancelEdit)
                    ProfileScreen(draft, isNew, state.busy, vm::changeDraft, { vm.saveProfile() }, vm::cancelEdit, rules)
                }
                Screen.HOME -> state.profile?.let { me ->
                    HomeScreen(
                        me, state.want, vm::want, search, vm::editProfile, rules, privacy, vm::signOut, { vm.deleteAccount() },
                    )
                }
                Screen.SEARCHING -> state.profile?.let { me ->
                    BackHandler(onBack = vm::cancelSearch)
                    SearchingScreen(me, state.mode, state.want, vm::cancelSearch)
                }
                Screen.TALK -> state.talk?.let { talk ->
                    var confirmLeave by remember { mutableStateOf(false) }
                    BackHandler { if (talk.end != null) vm.goHome() else confirmLeave = true }
                    TalkScreen(
                        talk,
                        TalkActions(
                            send = vm::send, next = { search(talk.mode) }, end = vm::endTalk, home = vm::goHome,
                            block = { vm.block() }, report = { reason, details -> vm.report(reason, details) },
                            askForVoice = { withMicrophone { vm.askForVoice() } },
                            acceptVoice = { withMicrophone { vm.acceptVoice() } },
                            stopVoice = { vm.stopVoice() }, hangUp = vm::hangUp,
                            toggleMute = vm::toggleMute, toggleSpeaker = vm::toggleSpeaker,
                        ),
                    )
                    if (confirmLeave && talk.end == null) AlertDialog(
                        onDismissRequest = { confirmLeave = false },
                        title = { Text("Leave ${talk.partner.name}?") },
                        text = { Text("You won't be able to find them again.") },
                        confirmButton = { TextButton(vm::goHome) { Text("Leave") } },
                        dismissButton = { TextButton({ confirmLeave = false }) { Text("Stay") } },
                    )
                }
                Screen.LOCKED_OUT -> state.lockedOut?.let { LockedOutScreen(it, vm::signOut, { vm.deleteAccount() }) }
            }
        }
    }
}

/** Runs an action once the microphone is allowed, asking for it if needed. */
@Composable
private fun rememberMicrophoneGate(onDenied: () -> Unit): (() -> Unit) -> Unit {
    val context = LocalContext.current
    var waiting by remember { mutableStateOf<(() -> Unit)?>(null) }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { granted ->
        // The notification permission is asked for alongside, but calls work without it.
        if (granted[Manifest.permission.RECORD_AUDIO] == true) waiting?.invoke() else onDenied()
        waiting = null
    }
    return { action ->
        if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
            action()
        } else {
            waiting = action
            launcher.launch(
                listOfNotNull(
                    Manifest.permission.RECORD_AUDIO,
                    Manifest.permission.POST_NOTIFICATIONS.takeIf { Build.VERSION.SDK_INT >= 33 },
                ).toTypedArray(),
            )
        }
    }
}
