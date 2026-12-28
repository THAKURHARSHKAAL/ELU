package com.strangertalk.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Send
import androidx.compose.material.icons.automirrored.rounded.VolumeUp
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.CallEnd
import androidx.compose.material.icons.rounded.Flag
import androidx.compose.material.icons.rounded.Mic
import androidx.compose.material.icons.rounded.MicOff
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.FilledIconButton
import androidx.compose.material3.FilledIconToggleButton
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.IconButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TextField
import androidx.compose.material3.TextFieldDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.strangertalk.app.End
import com.strangertalk.app.Talk
import com.strangertalk.app.call.CallStatus
import com.strangertalk.app.data.Message
import com.strangertalk.app.data.Mode
import com.strangertalk.app.data.ReportReason
import com.strangertalk.app.data.VoiceState
import com.strangertalk.app.data.countryName
import com.strangertalk.app.data.flag
import kotlinx.coroutines.delay

class TalkActions(
    val send: (String) -> Unit = {}, val next: () -> Unit = {}, val end: () -> Unit = {}, val home: () -> Unit = {},
    val block: () -> Unit = {}, val report: (ReportReason, String) -> Unit = { _, _ -> },
    val askForVoice: () -> Unit = {}, val acceptVoice: () -> Unit = {}, val stopVoice: () -> Unit = {},
    val hangUp: () -> Unit = {}, val toggleMute: () -> Unit = {}, val toggleSpeaker: () -> Unit = {},
)

@Composable
fun TalkScreen(talk: Talk, actions: TalkActions) {
    var reporting by rememberSaveable { mutableStateOf(false) }
    var blocking by rememberSaveable { mutableStateOf(false) }

    Column(Modifier.fillMaxSize()) {
        TopRow(talk, actions, { reporting = true }, { blocking = true })
        when {
            talk.voice == VoiceState.ON -> CallPanel(talk, actions)
            talk.voice == VoiceState.REQUESTED && talk.end == null -> VoiceRequest(talk, actions)
        }
        Messages(talk, Modifier.weight(1f))
        if (talk.end == null) Composer(actions.send) else Ended(talk, actions) { reporting = true }
    }

    if (reporting) ReportDialog({ reporting = false }) { reason, details -> reporting = false; actions.report(reason, details) }
    if (blocking) AlertDialog(
        onDismissRequest = { blocking = false },
        title = { Text("Block ${talk.partner.name}?") },
        text = { Text("This ends the conversation. You two won't be matched again.") },
        confirmButton = { TextButton({ blocking = false; actions.block() }) { Text("Block") } },
        dismissButton = { TextButton({ blocking = false }) { Text("Cancel") } },
    )
}

@Composable
private fun TopRow(talk: Talk, actions: TalkActions, onReport: () -> Unit, onBlock: () -> Unit) {
    var menu by remember { mutableStateOf(false) }
    val inCall = talk.voice == VoiceState.ON
    Row(Modifier.padding(start = 16.dp, end = 4.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
        // During a call the partner is shown large below instead.
        if (inCall) Spacer(Modifier.weight(1f)) else {
            Avatar(talk.partner.emoji, talk.partner.name, 44.dp)
            Column(Modifier.weight(1f).padding(horizontal = 12.dp)) {
                Text(talk.partner.name, style = MaterialTheme.typography.titleLarge)
                Text(
                    "${talk.partner.age}  ${flag(talk.partner.country)} ${countryName(talk.partner.country)}",
                    style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
        }
        if (talk.end == null) {
            if (talk.voice == VoiceState.OFF) IconButton(actions.askForVoice) {
                Icon(Icons.Rounded.Call, "Ask to talk by voice", tint = Coral)
            }
            TextButton(actions.next) { Text("Next", style = MaterialTheme.typography.titleMedium) }
        }
        if (!talk.reported) Box {
            IconButton({ menu = true }) { Icon(Icons.Rounded.MoreVert, "More") }
            DropdownMenu(menu, { menu = false }) {
                DropdownMenuItem({ Text("Report") }, { menu = false; onReport() })
                DropdownMenuItem({ Text("Block") }, { menu = false; onBlock() })
                if (talk.end == null) DropdownMenuItem({ Text("End conversation") }, { menu = false; actions.end() })
            }
        }
    }
}

@Composable
private fun CallPanel(talk: Talk, actions: TalkActions) {
    Column(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp).padding(bottom = 12.dp),
        Arrangement.spacedBy(4.dp), Alignment.CenterHorizontally,
    ) {
        Avatar(talk.partner.emoji, talk.partner.name, 116.dp)
        Text(talk.partner.name, style = MaterialTheme.typography.headlineMedium, modifier = Modifier.padding(top = 10.dp))
        Text(
            "${talk.partner.age}  ${flag(talk.partner.country)} ${countryName(talk.partner.country)}",
            style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        CallStatusText(talk)
        Row(Modifier.padding(top = 14.dp), Arrangement.spacedBy(24.dp), Alignment.CenterVertically) {
            RoundToggle(talk.muted, actions.toggleMute) {
                Icon(if (talk.muted) Icons.Rounded.MicOff else Icons.Rounded.Mic, if (talk.muted) "Unmute" else "Mute")
            }
            FilledIconButton(
                actions.hangUp, Modifier.size(72.dp),
                colors = IconButtonDefaults.filledIconButtonColors(MaterialTheme.colorScheme.error, MaterialTheme.colorScheme.onError),
            ) { Icon(Icons.Rounded.CallEnd, "Hang up", Modifier.size(32.dp)) }
            RoundToggle(talk.speaker, actions.toggleSpeaker) { Icon(Icons.AutoMirrored.Rounded.VolumeUp, "Speaker") }
        }
    }
}

@Composable
private fun RoundToggle(on: Boolean, onToggle: () -> Unit, icon: @Composable () -> Unit) = FilledIconToggleButton(
    on, { onToggle() }, Modifier.size(60.dp),
    colors = IconButtonDefaults.filledIconToggleButtonColors(
        containerColor = MaterialTheme.colorScheme.surfaceContainerHigh, contentColor = MaterialTheme.colorScheme.onSurface,
        checkedContainerColor = MaterialTheme.colorScheme.onSurface, checkedContentColor = MaterialTheme.colorScheme.surface,
    ),
    content = icon,
)

@Composable
private fun CallStatusText(talk: Talk) {
    val text = when (talk.callStatus) {
        CallStatus.CONNECTED -> {
            var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
            LaunchedEffect(Unit) { while (true) { now = System.currentTimeMillis(); delay(1_000) } }
            val seconds = ((now - (talk.callStartedAt ?: now)) / 1000).coerceAtLeast(0)
            "%d:%02d".format(seconds / 60, seconds % 60)
        }
        CallStatus.RECONNECTING -> "Reconnecting…"
        CallStatus.FAILED -> "The call didn't connect. You can keep texting."
        CallStatus.CONNECTING, null -> "Connecting…"
    }
    Text(text, style = MaterialTheme.typography.titleMedium, color = Mint, textAlign = TextAlign.Center)
}

@Composable
private fun VoiceRequest(talk: Talk, actions: TalkActions) {
    Surface(
        Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 4.dp).semantics { liveRegion = LiveRegionMode.Polite },
        shape = RoundedCornerShape(20.dp), color = MaterialTheme.colorScheme.secondaryContainer,
    ) {
        Row(Modifier.padding(start = 18.dp, end = 8.dp, top = 8.dp, bottom = 8.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(
                if (talk.voiceAskedByMe) "Waiting for ${talk.partner.name} to pick up…" else "${talk.partner.name} wants to talk by voice",
                Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge,
            )
            TextButton(actions.stopVoice) { Text(if (talk.voiceAskedByMe) "Cancel" else "No") }
            if (!talk.voiceAskedByMe) Button(actions.acceptVoice) { Text("Talk") }
        }
    }
}

@Composable
private fun Messages(talk: Talk, modifier: Modifier) {
    LazyColumn(
        modifier.fillMaxWidth().padding(horizontal = 16.dp), reverseLayout = true,
        contentPadding = PaddingValues(vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.Bottom),
    ) {
        items(talk.messages, key = { it.id }) { Bubble(it, mine = it.from == talk.role) }
        item {
            Text(
                "Don't share your real name, number or social accounts. If something feels off, tap Next or report it.",
                Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 16.dp),
                style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                textAlign = TextAlign.Center,
            )
        }
    }
}

@Composable
private fun Bubble(message: Message, mine: Boolean) {
    val shape = if (mine) RoundedCornerShape(20.dp, 20.dp, 6.dp, 20.dp) else RoundedCornerShape(20.dp, 20.dp, 20.dp, 6.dp)
    Row(Modifier.fillMaxWidth(), if (mine) Arrangement.End else Arrangement.Start) {
        Text(
            message.text,
            Modifier.widthIn(max = 290.dp).clip(shape)
                .background(if (mine) MaterialTheme.colorScheme.primaryContainer else MaterialTheme.colorScheme.surfaceContainerHigh)
                .padding(horizontal = 16.dp, vertical = 10.dp),
            style = MaterialTheme.typography.bodyLarge,
        )
    }
}

@Composable
private fun Composer(onSend: (String) -> Unit) {
    var text by rememberSaveable { mutableStateOf("") }
    val submit = { if (text.isNotBlank()) { onSend(text); text = "" } }
    Row(Modifier.padding(12.dp), verticalAlignment = Alignment.Bottom) {
        TextField(
            text, { text = it.take(500) }, Modifier.weight(1f), placeholder = { Text("Say something") }, maxLines = 4,
            shape = RoundedCornerShape(28.dp),
            colors = TextFieldDefaults.colors(
                focusedIndicatorColor = Color.Transparent, unfocusedIndicatorColor = Color.Transparent,
                focusedContainerColor = MaterialTheme.colorScheme.surfaceContainer,
                unfocusedContainerColor = MaterialTheme.colorScheme.surfaceContainer,
            ),
            keyboardOptions = KeyboardOptions(KeyboardCapitalization.Sentences, imeAction = ImeAction.Send),
            keyboardActions = KeyboardActions(onSend = { submit() }),
        )
        Spacer(Modifier.width(8.dp))
        FilledIconButton(submit, Modifier.size(56.dp), enabled = text.isNotBlank()) {
            Icon(Icons.AutoMirrored.Rounded.Send, "Send")
        }
    }
}

@Composable
private fun Ended(talk: Talk, actions: TalkActions, onReport: () -> Unit) {
    Surface(shape = RoundedCornerShape(topStart = 28.dp, topEnd = 28.dp), color = MaterialTheme.colorScheme.surfaceContainer) {
        Column(Modifier.fillMaxWidth().padding(20.dp), Arrangement.spacedBy(8.dp)) {
            Text(
                when (talk.end) {
                    End.BY_THEM -> "${talk.partner.name} left"
                    End.LOST -> "${talk.partner.name} lost connection"
                    else -> "Conversation ended"
                },
                style = MaterialTheme.typography.titleLarge,
            )
            Button(actions.next, Modifier.fillMaxWidth().heightIn(min = 56.dp)) {
                Text(if (talk.mode == Mode.VOICE) "Call someone new" else "Chat with someone new", style = MaterialTheme.typography.titleMedium)
            }
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween) {
                TextButton(actions.home) { Text("Back to home") }
                if (!talk.reported) TextButton(onReport) {
                    Icon(Icons.Rounded.Flag, null, Modifier.size(18.dp))
                    Text("Report", Modifier.padding(start = 6.dp))
                }
            }
        }
    }
}

@Composable
private fun ReportDialog(onDismiss: () -> Unit, onReport: (ReportReason, String) -> Unit) {
    var reason by rememberSaveable { mutableStateOf<ReportReason?>(null) }
    var details by rememberSaveable { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("What's wrong?") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState())) {
                ReportReason.entries.forEach { r ->
                    Row(
                        Modifier.fillMaxWidth().selectable(r == reason, role = Role.RadioButton) { reason = r }.padding(vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        RadioButton(r == reason, null)
                        Text(r.label, Modifier.padding(start = 12.dp), style = MaterialTheme.typography.bodyLarge)
                    }
                }
                OutlinedTextField(
                    details, { details = it.take(1000) }, Modifier.fillMaxWidth().padding(top = 8.dp),
                    label = { Text("Details (optional)") }, maxLines = 4,
                )
                Text(
                    "Recent messages are sent with your report. This also ends the conversation and blocks them.",
                    Modifier.padding(top = 12.dp), style = MaterialTheme.typography.bodyMedium,
                )
            }
        },
        confirmButton = { TextButton({ reason?.let { onReport(it, details) } }, enabled = reason != null) { Text("Report") } },
        dismissButton = { TextButton(onDismiss) { Text("Cancel") } },
    )
}
