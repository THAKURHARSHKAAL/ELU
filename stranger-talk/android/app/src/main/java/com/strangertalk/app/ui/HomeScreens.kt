package com.strangertalk.app.ui

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.ChatBubble
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.strangertalk.app.data.Card
import com.strangertalk.app.data.Mode
import com.strangertalk.app.data.flag

@Composable
fun HomeScreen(
    me: Card, want: String,
    onWant: (String) -> Unit, onSearch: (Mode) -> Unit, onEdit: () -> Unit,
    onRules: () -> Unit, onPrivacy: () -> Unit, onSignOut: () -> Unit, onDelete: () -> Unit,
) {
    var menu by rememberSaveable { mutableStateOf(false) }
    var pickCountry by rememberSaveable { mutableStateOf(false) }
    var confirmDelete by rememberSaveable { mutableStateOf(false) }

    Column(Modifier.fillMaxSize().padding(horizontal = 20.dp, vertical = 12.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Row(
                Modifier.weight(1f).clip(RoundedCornerShape(28.dp))
                    .clickable(onClickLabel = "Edit profile", role = Role.Button, onClick = onEdit).padding(6.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Avatar(me.emoji, me.name, 48.dp)
                Column(Modifier.padding(start = 12.dp)) {
                    Text(me.name, style = MaterialTheme.typography.titleLarge)
                    Text(
                        "${me.age}  ${flag(me.country)}  Edit",
                        style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
                    )
                }
            }
            Box {
                IconButton({ menu = true }) { Icon(Icons.Rounded.MoreVert, "Menu") }
                DropdownMenu(menu, { menu = false }) {
                    for ((label, action) in listOf(
                        "Community rules" to onRules, "Privacy policy" to onPrivacy, "Sign out" to onSignOut,
                        "Delete account" to { confirmDelete = true },
                    )) DropdownMenuItem({ Text(label) }, { menu = false; action() })
                }
            }
        }

        Column(
            Modifier.weight(1f).verticalScroll(rememberScrollState()),
            Arrangement.spacedBy(14.dp, Alignment.Bottom),
        ) {
            Text("Meet someone from", style = MaterialTheme.typography.headlineMedium, modifier = Modifier.padding(top = 24.dp))
            Surface(
                { pickCountry = true }, Modifier.fillMaxWidth(), shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surfaceContainer,
            ) {
                Row(Modifier.padding(horizontal = 20.dp, vertical = 18.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(
                        "${placeIcon(want)}  ${placeName(want)}", Modifier.weight(1f),
                        style = MaterialTheme.typography.titleLarge,
                    )
                    Icon(Icons.Rounded.ExpandMore, "Change")
                }
            }
            Spacer(Modifier.height(6.dp))
            ModeButton(
                Icons.Rounded.Call, "Voice call", "Hear a stranger in seconds", 148, Coral,
                MaterialTheme.colorScheme.onPrimary,
            ) { onSearch(Mode.VOICE) }
            ModeButton(
                Icons.Rounded.ChatBubble, "Text chat", "Type first, talk if you both want to", 112,
                MaterialTheme.colorScheme.secondaryContainer, MaterialTheme.colorScheme.onSecondaryContainer,
            ) { onSearch(Mode.CHAT) }
        }
    }

    if (pickCountry) CountryPicker(me.country, { onWant(it); pickCountry = false }, { pickCountry = false })
    if (confirmDelete) AlertDialog(
        onDismissRequest = { confirmDelete = false },
        title = { Text("Delete your account?") },
        text = { Text("Your profile and sign-in are erased right away. This can't be undone.") },
        confirmButton = {
            TextButton({ confirmDelete = false; onDelete() }) { Text("Delete", color = MaterialTheme.colorScheme.error) }
        },
        dismissButton = { TextButton({ confirmDelete = false }) { Text("Keep it") } },
    )
}

@Composable
private fun ModeButton(
    icon: ImageVector, title: String, text: String, height: Int, container: Color, content: Color, onClick: () -> Unit,
) {
    Surface(onClick, Modifier.fillMaxWidth().heightIn(min = height.dp), shape = RoundedCornerShape(32.dp), color = container, contentColor = content) {
        Row(Modifier.padding(24.dp), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.headlineMedium)
                Text(text, style = MaterialTheme.typography.bodyLarge)
            }
            Icon(icon, null, Modifier.size(36.dp))
        }
    }
}

@Composable
fun SearchingScreen(me: Card, mode: Mode, want: String, onCancel: () -> Unit) {
    val progress by rememberInfiniteTransition(label = "search").animateFloat(
        0f, 1f, infiniteRepeatable(tween(3_600, easing = LinearEasing)), label = "rings",
    )
    Column(Modifier.fillMaxSize().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(Modifier.weight(1f).fillMaxWidth(), Alignment.Center) {
            Canvas(Modifier.size(340.dp)) {
                val inner = 60.dp.toPx()
                repeat(3) { i ->
                    val p = (progress + i / 3f) % 1f
                    drawCircle(
                        Mint.copy(alpha = (1 - p) * 0.55f), inner + (size.minDimension / 2 - inner) * p,
                        style = Stroke(2.dp.toPx()),
                    )
                }
            }
            Avatar(me.emoji, me.name, 120.dp)
        }
        Text("Finding someone…", style = MaterialTheme.typography.headlineMedium)
        Spacer(Modifier.height(6.dp))
        Text(
            "${if (mode == Mode.VOICE) "Voice call" else "Text chat"}  ·  ${placeIcon(want)} ${placeName(want)}",
            style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant,
            textAlign = TextAlign.Center,
        )
        Spacer(Modifier.height(32.dp))
        OutlinedButton(onCancel, Modifier.fillMaxWidth().heightIn(min = 56.dp)) {
            Text("Cancel", style = MaterialTheme.typography.titleMedium)
        }
    }
}
