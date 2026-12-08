package com.rudead.app.ui.screens

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.rudead.app.ui.Card
import com.rudead.app.ui.Chip
import com.rudead.app.ui.KeeperViewModel
import com.rudead.app.ui.Lantern
import com.rudead.app.ui.Primary
import com.rudead.app.ui.RowSpaced
import com.rudead.app.ui.Secondary
import com.rudead.app.ui.theme.K

private val EMAIL = Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")

@Composable
fun SetupScreen(vm: KeeperViewModel, onDone: () -> Unit) {
    var step by rememberSaveable { mutableIntStateOf(0) }
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var window by rememberSaveable { mutableIntStateOf(24) }
    val keepers = remember { mutableStateListOf<Pair<String, String>>() }
    var kName by remember { mutableStateOf("") }
    var kEmail by remember { mutableStateOf("") }
    val busy by vm.busy.collectAsState()
    val error by vm.error.collectAsState()
    val askNotifications = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { onDone() }

    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).imePadding().padding(horizontal = 24.dp, vertical = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        when (step) {
            0 -> {
                Lantern(1f, Modifier.fillMaxWidth().height(260.dp))
                Text("ARE YOU DEAD? WE HOPE NOT.", color = K.Amber, style = MaterialTheme.typography.titleMedium)
                Text("If you go quiet, the people you choose will know.", style = MaterialTheme.typography.displaySmall)
                Text(
                    "No daily chores. Use your phone as usual and your lantern stays lit. If it goes quiet for too long, we ask you first, then gently reach your keepers.",
                    color = K.Muted, style = MaterialTheme.typography.bodyLarge,
                )
                Card {
                    Text("“Am I my brother’s keeper?”", style = MaterialTheme.typography.titleMedium)
                    Text("Genesis 4:9. The answer is yes, and we keep each other.", color = K.Muted, style = MaterialTheme.typography.bodyMedium)
                }
                Text("Your keepers see only “OK” or “quiet for 20 h”. Never your apps, messages or location.", color = K.Quiet, style = MaterialTheme.typography.bodyMedium)
                Primary("Set up in a minute", { step = 1 }, Modifier.fillMaxWidth())
            }
            1 -> {
                Text("1 of 2", color = K.Quiet)
                Text("What should your keepers call you?", style = MaterialTheme.typography.displaySmall)
                OutlinedTextField(name, { name = it.take(60) }, label = { Text("Your name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(
                    email, { email = it.trim() }, label = { Text("Your email") }, singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth(),
                )
                Text("No password. We use your email only to check on you and to restore your account.", color = K.Quiet, style = MaterialTheme.typography.bodyMedium)
                Primary("Next", { step = 2 }, Modifier.fillMaxWidth(), enabled = name.isNotBlank() && EMAIL.matches(email))
            }
            else -> {
                Text("2 of 2", color = K.Quiet)
                Text("Who should we ask about you?", style = MaterialTheme.typography.displaySmall)
                Text("They get an invite first. Nobody is added without saying yes. Up to 5.", color = K.Muted)
                keepers.forEach { (n, e) ->
                    Card { Text(n, style = MaterialTheme.typography.titleMedium); Text(e, color = K.Quiet, style = MaterialTheme.typography.bodyMedium) }
                }
                if (keepers.size < 5) {
                    Card(border = K.Amber) {
                        OutlinedTextField(kName, { kName = it.take(60) }, label = { Text("Their name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
                        OutlinedTextField(
                            kEmail, { kEmail = it.trim() }, label = { Text("Their email") }, singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email), modifier = Modifier.fillMaxWidth(),
                        )
                        Secondary("+ Add keeper", {
                            keepers.add(kName.trim() to kEmail); kName = ""; kEmail = ""
                        }, Modifier.fillMaxWidth())
                    }
                }
                Text("Ask them if I'm quiet for", style = MaterialTheme.typography.titleMedium)
                RowSpaced {
                    listOf(12, 24, 48).forEach { h -> Chip("$h h", window == h, { window = h }, Modifier.weight(1f)) }
                }
                Text("Your sleep hours (11 pm to 7 am) never count. You can change this later.", color = K.Quiet, style = MaterialTheme.typography.bodyMedium)
                error?.let { Text(it, color = K.Coral) }
                Spacer(Modifier.size(4.dp))
                val pending = kName.isNotBlank() && EMAIL.matches(kEmail)
                Primary(
                    if (busy) "Lighting your lantern…" else "Light my lantern",
                    {
                        vm.clearError()
                        val all = keepers.toList() + if (pending) listOf(kName.trim() to kEmail) else emptyList()
                        vm.register(name.trim(), email, window, all) {
                            if (Build.VERSION.SDK_INT >= 33) askNotifications.launch(Manifest.permission.POST_NOTIFICATIONS) else onDone()
                        }
                    },
                    Modifier.fillMaxWidth(),
                    enabled = !busy && (keepers.isNotEmpty() || pending),
                )
            }
        }
    }
}
