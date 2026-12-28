package com.strangertalk.app.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Casino
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.strangertalk.app.R
import com.strangertalk.app.data.Card
import com.strangertalk.app.data.MIN_AGE
import com.strangertalk.app.data.NotAllowed
import com.strangertalk.app.data.countryName
import com.strangertalk.app.data.emojis
import com.strangertalk.app.data.flag
import com.strangertalk.app.data.randomName
import java.text.DateFormat
import java.util.Date

@Composable
fun SignInScreen(busy: Boolean, onSignIn: () -> Unit, onPrivacy: () -> Unit) {
    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(28.dp)) {
        Spacer(Modifier.height(48.dp))
        Box(Modifier.height(150.dp)) {
            Avatar("🦊", "Quiet Otter", 104.dp)
            Avatar("🐙", "Misty Kite", 88.dp, Modifier.offset(82.dp, 52.dp))
        }
        Spacer(Modifier.height(36.dp))
        Text("Talk to someone you've never met", style = MaterialTheme.typography.displaySmall)
        Spacer(Modifier.height(14.dp))
        Text(
            "Call or chat with people around the world. They see an emoji, a made-up name, your age and your country.",
            style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(40.dp))
        Button(
            onSignIn, Modifier.fillMaxWidth().heightIn(min = 56.dp), enabled = !busy,
            colors = ButtonDefaults.buttonColors(containerColor = Color.White, contentColor = Color(0xFF1F1F1F)),
        ) {
            if (busy) CircularProgressIndicator(Modifier.size(20.dp), strokeWidth = 2.dp)
            else Icon(painterResource(R.drawable.ic_google), null, Modifier.size(20.dp), tint = Color.Unspecified)
            Spacer(Modifier.width(12.dp))
            Text("Continue with Google", style = MaterialTheme.typography.titleMedium)
        }
        Spacer(Modifier.height(14.dp))
        Text(
            "Google sign-in keeps out banned accounts. Your Google name, photo and email are never shown to anyone.",
            style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        TextButton(onPrivacy, Modifier.offset((-12).dp)) { Text("Privacy policy") }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun ProfileScreen(
    card: Card, isNew: Boolean, busy: Boolean,
    onChange: (Card) -> Unit, onSave: () -> Unit, onCancel: () -> Unit, onRules: () -> Unit,
) {
    var pickCountry by rememberSaveable { mutableStateOf(false) }
    var agreed by rememberSaveable { mutableStateOf(!isNew) }
    var confirmAge by rememberSaveable { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 24.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(24.dp),
    ) {
        Text(if (isNew) "Who will you be?" else "Your profile", style = MaterialTheme.typography.headlineMedium)

        Row(verticalAlignment = Alignment.CenterVertically) {
            Avatar(card.emoji, card.name, 84.dp)
            Column(Modifier.weight(1f).padding(start = 18.dp)) {
                Text(card.name, style = MaterialTheme.typography.titleLarge)
                Text(
                    "${flag(card.country)} ${countryName(card.country)}",
                    style = MaterialTheme.typography.bodyLarge, color = MaterialTheme.colorScheme.onSurfaceVariant,
                )
            }
            IconButton({ onChange(card.copy(name = randomName())) }) {
                Icon(Icons.Rounded.Casino, "Another random name", tint = MaterialTheme.colorScheme.primary)
            }
        }

        FlowRow(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Arrangement.spacedBy(4.dp), maxItemsInEachRow = 8) {
            emojis.forEach { emoji ->
                val selected = emoji == card.emoji
                Box(
                    Modifier.size(40.dp).clip(CircleShape)
                        .background(if (selected) MaterialTheme.colorScheme.secondaryContainer else Color.Transparent)
                        .border(2.dp, if (selected) Mint else Color.Transparent, CircleShape)
                        .selectable(selected, role = Role.RadioButton) { onChange(card.copy(emoji = emoji)) },
                    Alignment.Center,
                ) { Text(emoji, style = MaterialTheme.typography.titleLarge) }
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalAlignment = Alignment.Top) {
            OutlinedTextField(
                value = if (card.age == 0) "" else card.age.toString(),
                onValueChange = { text -> onChange(card.copy(age = text.filter(Char::isDigit).take(2).toIntOrNull() ?: 0)) },
                modifier = Modifier.width(104.dp),
                label = { Text("Age") }, singleLine = true, shape = RoundedCornerShape(16.dp),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            )
            Box(Modifier.weight(1f)) {
                OutlinedTextField(
                    value = "${flag(card.country)}  ${countryName(card.country)}", onValueChange = { }, readOnly = true,
                    modifier = Modifier.fillMaxWidth(), label = { Text("Country") }, singleLine = true,
                    shape = RoundedCornerShape(16.dp),
                )
                Box(
                    Modifier.matchParentSize().clip(RoundedCornerShape(16.dp))
                        .clickable(role = Role.Button) { pickCountry = true }
                        .semantics { contentDescription = "Change country" },
                )
            }
        }

        if (isNew) Row(verticalAlignment = Alignment.CenterVertically) {
            Row(
                Modifier.weight(1f).toggleable(agreed, role = Role.Checkbox) { agreed = it },
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Checkbox(agreed, null, Modifier.padding(end = 12.dp, top = 12.dp, bottom = 12.dp))
                Text("I'll be respectful and follow the rules", style = MaterialTheme.typography.bodyLarge)
            }
            TextButton(onRules) { Text("Read rules") }
        }

        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Button(
                { if (card.age < MIN_AGE) confirmAge = true else onSave() },
                Modifier.fillMaxWidth().heightIn(min = 56.dp), enabled = !busy && agreed && card.age > 0,
            ) { Text(if (isNew) "Start talking" else "Save", style = MaterialTheme.typography.titleMedium) }
            if (!isNew) TextButton(onCancel, Modifier.fillMaxWidth()) { Text("Cancel") }
        }
    }

    if (pickCountry) CountryPicker(
        detected = null, onPick = { onChange(card.copy(country = it)); pickCountry = false }, onDismiss = { pickCountry = false },
    )
    // A mistyped age would lock the account for good, so check first.
    if (confirmAge) AlertDialog(
        onDismissRequest = { confirmAge = false },
        title = { Text("Are you ${card.age}?") },
        text = { Text("Please check that your age is right before you continue.") },
        confirmButton = { TextButton({ confirmAge = false; onSave() }) { Text("Yes, I'm ${card.age}") } },
        dismissButton = { TextButton({ confirmAge = false }) { Text("Change it") } },
    )
}

@Composable
fun LockedOutScreen(why: NotAllowed, onSignOut: () -> Unit, onDelete: () -> Unit) {
    val until = remember(why) { why.until?.let { DateFormat.getDateInstance(DateFormat.LONG).format(Date(it)) } }
    CenteredMessage(
        title = if (why.underage) "Stranger Talk is for adults" else "Your account is paused",
        text = if (why.underage) "You need to be 18 or older to use this app."
        else "Several people reported you for breaking the community rules. You can come back on $until.",
    ) {
        Button(onSignOut) { Text("Sign out") }
        TextButton(onDelete) { Text("Delete my account") }
    }
}

@Composable
fun OfflineScreen(onRetry: () -> Unit) = CenteredMessage(
    "Can't connect", "Check your internet connection, then try again.",
) { Button(onRetry) { Text("Try again") } }

@Composable
private fun CenteredMessage(title: String, text: String, actions: @Composable () -> Unit) {
    Column(
        Modifier.fillMaxSize().padding(32.dp), Arrangement.spacedBy(12.dp, Alignment.CenterVertically),
        Alignment.CenterHorizontally,
    ) {
        Text(title, style = MaterialTheme.typography.headlineMedium, textAlign = TextAlign.Center)
        Text(
            text, style = MaterialTheme.typography.bodyLarge, textAlign = TextAlign.Center,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )
        Spacer(Modifier.height(8.dp))
        actions()
    }
}
