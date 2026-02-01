package com.rudead.app.ui.screens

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
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import com.rudead.app.R
import com.rudead.app.monitor.MonitoringScheduler
import com.rudead.app.viewmodel.SettingsViewModel

@Composable
fun SettingsScreen(
    settingsViewModel: SettingsViewModel,
    paddingValues: androidx.compose.foundation.layout.PaddingValues
) {
    val context = LocalContext.current
    val settings by settingsViewModel.settings.collectAsState()

    var inactivityHours by remember { mutableStateOf(settings.inactivityThresholdHours.toString()) }
    var graceMinutes by remember { mutableStateOf(settings.gracePeriodMinutes.toString()) }
    var checkIntervalHours by remember { mutableStateOf(settings.checkIntervalHours.toString()) }
    var smsEnabled by remember { mutableStateOf(settings.smsEnabled) }
    var notificationsEnabled by remember { mutableStateOf(settings.notificationsEnabled) }

    LaunchedEffect(settings) {
        inactivityHours = settings.inactivityThresholdHours.toString()
        graceMinutes = settings.gracePeriodMinutes.toString()
        checkIntervalHours = settings.checkIntervalHours.toString()
        smsEnabled = settings.smsEnabled
        notificationsEnabled = settings.notificationsEnabled
    }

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
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                OutlinedTextField(
                    modifier = Modifier.fillMaxWidth(),
                    value = inactivityHours,
                    onValueChange = { inactivityHours = it.filter { ch -> ch.isDigit() } },
                    label = { Text(stringResource(R.string.label_inactivity_threshold)) }
                )
                OutlinedTextField(
                    modifier = Modifier.fillMaxWidth(),
                    value = graceMinutes,
                    onValueChange = { graceMinutes = it.filter { ch -> ch.isDigit() } },
                    label = { Text(stringResource(R.string.label_grace_period)) }
                )
                OutlinedTextField(
                    modifier = Modifier.fillMaxWidth(),
                    value = checkIntervalHours,
                    onValueChange = { checkIntervalHours = it.filter { ch -> ch.isDigit() } },
                    label = { Text(stringResource(R.string.label_check_interval)) }
                )
                RowToggle(
                    label = stringResource(R.string.label_sms_enabled),
                    checked = smsEnabled,
                    onCheckedChange = { smsEnabled = it }
                )
                RowToggle(
                    label = stringResource(R.string.label_push_enabled),
                    checked = notificationsEnabled,
                    onCheckedChange = { notificationsEnabled = it }
                )
                Spacer(modifier = Modifier.height(4.dp))
                Button(
                    modifier = Modifier.fillMaxWidth(),
                    onClick = {
                        val inactivity = inactivityHours.toIntOrNull()?.coerceAtLeast(1) ?: 12
                        val grace = graceMinutes.toIntOrNull()?.coerceAtLeast(5) ?: 30
                        val interval = checkIntervalHours.toIntOrNull()?.coerceAtLeast(1) ?: 6
                        settingsViewModel.updateSettings {
                            it.copy(
                                inactivityThresholdHours = inactivity,
                                gracePeriodMinutes = grace,
                                checkIntervalHours = interval,
                                smsEnabled = smsEnabled,
                                notificationsEnabled = notificationsEnabled
                            )
                        }
                        if (settings.monitoringEnabled) {
                            MonitoringScheduler.schedule(context, interval)
                        }
                    }
                ) {
                    Text(text = stringResource(R.string.cta_save))
                }
            }
        }
    }
}

@Composable
private fun RowToggle(
    label: String,
    checked: Boolean,
    onCheckedChange: (Boolean) -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Text(text = label, style = MaterialTheme.typography.bodyMedium)
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

