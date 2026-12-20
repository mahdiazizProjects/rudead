package com.rudead.app.ui.screens

import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.rudead.app.faith.Verses
import com.rudead.app.ui.Card
import com.rudead.app.ui.KeeperViewModel
import com.rudead.app.ui.Lantern
import com.rudead.app.ui.Primary
import com.rudead.app.ui.RowSpaced
import com.rudead.app.ui.Secondary
import com.rudead.app.ui.hoursAgo
import com.rudead.app.ui.theme.K
import kotlinx.coroutines.delay

@Composable
fun HomeScreen(vm: KeeperViewModel, healthy: Boolean, onFix: () -> Unit) {
    val s by vm.local.collectAsState()
    val me by vm.me.collectAsState()
    val st = s ?: return
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(Unit) { while (true) { delay(60_000); now = System.currentTimeMillis() } }
    var confirmHelp by remember { mutableStateOf(false) }
    var thanks by remember { mutableStateOf<String?>(null) }

    val windowMs = st.windowHours * 3_600_000f
    val quiet = (now - st.lastHumanAt).coerceAtLeast(0)
    val burn = 1f - (quiet / windowMs)
    val away = st.awayUntil > now
    val title = when {
        away -> "Resting while you're away"
        burn > 0.6f -> "Your lantern is lit"
        burn > 0.2f -> "Burning low"
        else -> "Almost out"
    }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(if (st.name.isBlank()) "Welcome" else "Hi, ${st.name}", color = K.Quiet)
                Text("Brother's Keeper", style = MaterialTheme.typography.headlineSmall)
            }
            TextButton(onClick = onFix) { Text(if (healthy) "● Auto check-ins on" else "● Needs a fix", color = if (healthy) K.Sage else K.Amber) }
        }

        Box(
            Modifier
                .fillMaxWidth()
                .height(300.dp)
                .semantics { contentDescription = "Lantern. Tap to say I'm OK."; }
                .clickable(remember { MutableInteractionSource() }, null, role = Role.Button) {
                    vm.checkIn("ok"); now = System.currentTimeMillis(); thanks = "Relit. Thanks for checking in."
                },
        ) { Lantern(if (away) 0.6f else burn, Modifier.fillMaxSize()) }

        Text(title, style = MaterialTheme.typography.displaySmall, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center)
        Text(
            thanks ?: "Last seen ${hoursAgo(st.lastHumanAt, now)} · checks in on its own",
            color = K.Muted, modifier = Modifier.fillMaxWidth(), textAlign = TextAlign.Center,
        )
        LinearProgressIndicator(progress = { burn.coerceIn(0f, 1f) }, modifier = Modifier.fillMaxWidth().height(8.dp), color = if (burn > 0.4f) K.Amber else K.Coral, trackColor = K.Surface)

        RowSpaced {
            Primary("I'm OK", { vm.checkIn("ok"); now = System.currentTimeMillis(); thanks = "Relit. Thanks for checking in." }, Modifier.weight(1f))
            Secondary("Hard day", { vm.checkIn("hard"); now = System.currentTimeMillis(); thanks = "Your keepers will reach out. You're not alone." }, Modifier.weight(1f))
        }

        if (st.faith) {
            val v = Verses.forDay()
            Card {
                Text("MORNING MERCY", color = K.Amber, style = MaterialTheme.typography.bodyMedium)
                Text("“${v.text}”", style = MaterialTheme.typography.titleMedium)
                Text("${v.ref} (WEB)", color = K.Quiet, style = MaterialTheme.typography.bodyMedium)
                Text(v.thought, color = K.Muted, style = MaterialTheme.typography.bodyMedium)
            }
        }

        me?.let { m ->
            val names = m.contacts.filter { it.status != "declined" }.joinToString(" and ") { it.name }
            if (names.isNotBlank()) Card { Text(names, style = MaterialTheme.typography.titleMedium); Text("look after your lantern", color = K.Quiet) }
        }

        TextButton(onClick = { confirmHelp = true }, modifier = Modifier.fillMaxWidth()) { Text("I need help now", color = K.Coral) }
    }

    if (confirmHelp) {
        AlertDialog(
            onDismissRequest = { confirmHelp = false },
            title = { Text("Alert your keepers now?") },
            text = { Text("They'll be asked to call you right away. If you're in danger, call 911. If you're thinking about suicide, call or text 988.") },
            confirmButton = { TextButton(onClick = { vm.checkIn("help"); confirmHelp = false; thanks = "Your keepers have been alerted." }) { Text("Alert them", color = K.Coral) } },
            dismissButton = { TextButton(onClick = { confirmHelp = false }) { Text("Cancel") } },
        )
    }
}
