package com.rudead.app.ui.screens

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.rudead.app.R
import com.rudead.app.monitor.MonitoringScheduler
import com.rudead.app.monitor.UsageAccess
import com.rudead.app.ui.util.formatDuration
import com.rudead.app.ui.util.formatEpoch
import com.rudead.app.viewmodel.SettingsViewModel

@Composable
fun StatusScreen(
    settingsViewModel: SettingsViewModel,
    paddingValues: androidx.compose.foundation.layout.PaddingValues
) {
    val context = LocalContext.current
    val settings by settingsViewModel.settings.collectAsState()
    val state by settingsViewModel.state.collectAsState()
    val notificationsPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {}
    val smsPermissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {}

    val hasUsageAccess = UsageAccess.hasUsageAccess(context)
    val hasNotificationPermission = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.POST_NOTIFICATIONS
    ) == PackageManager.PERMISSION_GRANTED
    val hasSmsPermission = ContextCompat.checkSelfPermission(
        context,
        Manifest.permission.SEND_SMS
    ) == PackageManager.PERMISSION_GRANTED

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(paddingValues)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(text = stringResource(R.string.app_tagline), style = MaterialTheme.typography.titleMedium)
                Text(
                    text = "Last unlock: ${formatEpoch(state.lastUnlockMillis)}",
                    style = MaterialTheme.typography.bodyMedium
                )
                Text(
                    text = "Last check: ${formatEpoch(state.lastCheckMillis)}",
                    style = MaterialTheme.typography.bodyMedium
                )
                Text(
                    text = "Last escalation: ${formatEpoch(state.lastEscalationMillis)}",
                    style = MaterialTheme.typography.bodyMedium
                )
                Text(
                    text = "Inactivity: ${formatDuration(System.currentTimeMillis() - maxOf(state.lastUnlockMillis, state.lastUsageMillis))}",
                    style = MaterialTheme.typography.bodyMedium
                )
            }
        }

        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text(text = "Monitoring enabled", style = MaterialTheme.typography.titleSmall)
                    Switch(
                        checked = settings.monitoringEnabled,
                        onCheckedChange = { enabled ->
                            settingsViewModel.updateSettings { it.copy(monitoringEnabled = enabled) }
                            if (enabled) {
                                MonitoringScheduler.schedule(context, settings.checkIntervalHours)
                            } else {
                                MonitoringScheduler.cancel(context)
                            }
                        }
                    )
                }
                Button(
                    onClick = { MonitoringScheduler.runImmediateCheck(context) },
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(text = stringResource(R.string.cta_test_alert))
                }
            }
        }

        if (!hasUsageAccess || !hasNotificationPermission || !hasSmsPermission) {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = stringResource(R.string.label_permissions_title),
                        style = MaterialTheme.typography.titleSmall
                    )
                    Text(
                        text = stringResource(R.string.label_permissions_body),
                        style = MaterialTheme.typography.bodyMedium
                    )
                    Spacer(modifier = Modifier.height(4.dp))
                    if (!hasUsageAccess) {
                        Button(
                            modifier = Modifier.fillMaxWidth(),
                            onClick = {
                                context.startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
                            }
                        ) {
                            Text(text = "Enable usage access")
                        }
                    }
                    if (!hasNotificationPermission) {
                        Button(
                            modifier = Modifier.fillMaxWidth(),
                            onClick = { notificationsPermissionLauncher.launch(Manifest.permission.POST_NOTIFICATIONS) }
                        ) {
                            Text(text = "Enable notifications")
                        }
                    }
                    if (!hasSmsPermission) {
                        Button(
                            modifier = Modifier.fillMaxWidth(),
                            onClick = { smsPermissionLauncher.launch(Manifest.permission.SEND_SMS) }
                        ) {
                            Text(text = "Enable SMS")
                        }
                    }
                }
            }
        }
    }
}

