package com.rudead.app.ui.screens

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.rudead.app.ui.Avatar
import com.rudead.app.ui.Card
import com.rudead.app.ui.KeeperViewModel
import com.rudead.app.ui.Lantern
import com.rudead.app.ui.Primary
import com.rudead.app.ui.Secondary
import com.rudead.app.ui.hoursAgo
import com.rudead.app.ui.theme.K

/** "Lantern street": the people who keep you, and the people you keep. */
@Composable
fun StreetScreen(vm: KeeperViewModel) {
    val me by vm.me.collectAsState()
    val s by vm.local.collectAsState()
    var name by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var sent by remember { mutableStateOf<String?>(null) }
    LaunchedEffect(Unit) { vm.refresh() }
    val now = System.currentTimeMillis()

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Lantern street", style = MaterialTheme.typography.displaySmall)
        Text("You look after each other. You see whose light is on, never what they do.", color = K.Muted)

        val watching = me?.watching.orEmpty()
        if (watching.isNotEmpty()) {
            Text("You're keeping", style = MaterialTheme.typography.titleMedium)
            watching.forEach { w ->
                val burn = 1f - (now - w.lastHumanAt) / (w.windowHours * 3_600_000f)
                Card(border = if (burn < 0.3f) K.Coral else K.Line) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Lantern(burn, Modifier.width(44.dp).height(64.dp))
                        Column(Modifier.weight(1f).padding(start = 10.dp)) {
                            Text(w.name, style = MaterialTheme.typography.titleMedium)
                            Text(if (burn > 0.3f) "Lit · ${hoursAgo(w.lastHumanAt, now)}" else "Quiet for ${hoursAgo(w.lastHumanAt, now).removeSuffix(" ago")}", color = if (burn > 0.3f) K.Quiet else K.Coral)
                        }
                    }
                    Secondary(if (s?.faith == true) "Pray for ${w.name}" else "Send a little light", { vm.pray(w.uid) { sent = "${w.name} will know you're thinking of them." } }, Modifier.fillMaxWidth())
                }
            }
            sent?.let { Text(it, color = K.Sage) }
        }

        Text("Your keepers", style = MaterialTheme.typography.titleMedium)
        me?.contacts.orEmpty().forEach { c ->
            Card {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Avatar(c.name, if (c.status == "accepted") K.Sage else null)
                    Column(Modifier.weight(1f).padding(start = 12.dp)) {
                        Text(c.name, style = MaterialTheme.typography.titleMedium)
                        Text(
                            when (c.status) { "accepted" -> "Said yes"; "declined" -> "Stepped back"; else -> "Invite sent" },
                            color = if (c.status == "accepted") K.Sage else K.Quiet,
                        )
                    }
                    TextButton(onClick = { vm.removeKeeper(c.id) }) { Text("Remove", color = K.Quiet) }
                }
            }
        }
        if ((me?.contacts?.size ?: 0) < 5) {
            Card(border = K.Amber) {
                Text("Add a keeper", style = MaterialTheme.typography.titleMedium)
                OutlinedTextField(name, { name = it.take(60) }, label = { Text("Their name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(email, { email = it.trim() }, label = { Text("Their email") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth())
                Primary("Send invite", { vm.addKeeper(name, email); name = ""; email = "" }, Modifier.fillMaxWidth(), enabled = name.isNotBlank() && email.contains("@"))
            }
        }
        if (s?.faith == true) {
            Text("“Two are better than one, because they have a good reward for their labor.” Ecclesiastes 4:9 (WEB)", color = K.Quiet, style = MaterialTheme.typography.bodyMedium)
        }
    }
}
