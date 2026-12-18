package com.rudead.app.ui.screens

import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import com.rudead.app.BuildConfig
import com.rudead.app.ui.Card
import com.rudead.app.ui.Chip
import com.rudead.app.ui.KeeperViewModel
import com.rudead.app.ui.RowSpaced
import com.rudead.app.ui.hoursAgo
import com.rudead.app.ui.theme.K

data class Health(val notifications: Boolean, val batteryUnrestricted: Boolean) {
    val ok get() = notifications && batteryUnrestricted
}

@Composable
private fun Check(title: String, detail: String, ok: Boolean, fix: (() -> Unit)?) {
    Row(Modifier.fillMaxWidth().padding(vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        Text(if (ok) "✓" else "!", color = if (ok) K.Sage else K.Amber, style = MaterialTheme.typography.titleMedium, modifier = Modifier.padding(end = 12.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleMedium)
            Text(detail, color = K.Quiet, style = MaterialTheme.typography.bodyMedium)
        }
        if (!ok && fix != null) TextButton(onClick = fix) { Text("Fix it", color = K.Amber) }
    }
}

@Composable
fun SettingsScreen(vm: KeeperViewModel, health: Health, onDeleted: () -> Unit) {
    val ctx = LocalContext.current
    val s by vm.local.collectAsState()
    val st = s ?: return
    var confirmDelete by remember { mutableStateOf(false) }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 22.dp, vertical = 20.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Text("Is my lantern working?", style = MaterialTheme.typography.displaySmall)
        Card {
            Check("Background check-ins", "Last sent ${hoursAgo(st.lastHeartbeatAt)}, all on its own", st.lastHeartbeatAt > 0, null)
            Check(
                "Notifications", if (health.notifications) "“You good?” can reach you" else "Off: we can't ask you first", health.notifications,
            ) { ctx.startActivity(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, ctx.packageName)) }
            // The general battery list needs no special permission (unlike the direct exemption request).
            Check(
                "Battery setting",
                if (health.batteryUnrestricted) "Unrestricted: check-ins keep running" else "Find Keeper and choose “Don't optimize” or “Unrestricted”",
                health.batteryUnrestricted,
            ) { ctx.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) }
        }

        Text("Ask my keepers if I'm quiet for", style = MaterialTheme.typography.titleMedium)
        RowSpaced { listOf(12, 24, 48).forEach { h -> Chip("$h h", st.windowHours == h, { vm.setWindow(h) }, Modifier.weight(1f)) } }
        Text("Sleep hours ${st.sleepStart} to ${st.sleepEnd} never count.", color = K.Quiet, style = MaterialTheme.typography.bodyMedium)

        Text("Going away?", style = MaterialTheme.typography.titleMedium)
        val away = st.awayUntil > System.currentTimeMillis()
        RowSpaced {
            Chip("12 h", false, { vm.setAway(12) }, Modifier.weight(1f))
            Chip("3 days", false, { vm.setAway(72) }, Modifier.weight(1f))
            Chip(if (away) "Back now" else "Off", !away, { vm.setAway(0) }, Modifier.weight(1f))
        }
        if (away) Text("Paused until ${java.text.DateFormat.getDateTimeInstance().format(java.util.Date(st.awayUntil))}", color = K.Amber)

        Card {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Scripture and prayer", style = MaterialTheme.typography.titleMedium)
                    Text("Morning mercy verse, “Pray for”, and a quiet verse in keeper emails", color = K.Quiet, style = MaterialTheme.typography.bodyMedium)
                }
                Switch(st.faith, { vm.setFaith(it) })
            }
        }

        Card {
            Text("If you're struggling", style = MaterialTheme.typography.titleMedium)
            Text("Keeper is not an emergency service. In danger, call 911. Thinking about suicide, call or text 988.", color = K.Muted, style = MaterialTheme.typography.bodyMedium)
            TextButton(onClick = { ctx.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:988"))) }) { Text("Call 988", color = K.Amber) }
        }

        Text("We store your name and email, your keepers' names and emails, check-in times and your phone's battery level. Nothing about what you do on your phone, and never your location.", color = K.Quiet, style = MaterialTheme.typography.bodyMedium)
        TextButton(onClick = { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.API_BASE.trimEnd('/') + "/privacy"))) }) { Text("Privacy policy", color = K.Amber) }
        TextButton(onClick = { confirmDelete = true }) { Text("Delete my account and data", color = K.Coral) }
    }

    if (confirmDelete) {
        AlertDialog(
            onDismissRequest = { confirmDelete = false },
            title = { Text("Delete everything?") },
            text = { Text("Your account, your keepers and all check-ins are deleted from our server. This can't be undone.") },
            confirmButton = { TextButton(onClick = { confirmDelete = false; vm.deleteEverything(onDeleted) }) { Text("Delete", color = K.Coral) } },
            dismissButton = { TextButton(onClick = { confirmDelete = false }) { Text("Cancel") } },
        )
    }
}
