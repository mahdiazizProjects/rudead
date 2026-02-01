package com.rudead.app.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.rudead.app.data.MonitoringSettings
import com.rudead.app.data.MonitoringState
import com.rudead.app.data.SettingsStore
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch

class SettingsViewModel(private val settingsStore: SettingsStore) : ViewModel() {
    val settings: StateFlow<MonitoringSettings> = settingsStore.settingsFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        MonitoringSettings(
            inactivityThresholdHours = 12,
            gracePeriodMinutes = 30,
            checkIntervalHours = 6,
            smsEnabled = true,
            notificationsEnabled = true,
            monitoringEnabled = false
        )
    )

    val state: StateFlow<MonitoringState> = settingsStore.stateFlow.stateIn(
        viewModelScope,
        SharingStarted.WhileSubscribed(5_000),
        MonitoringState(
            lastUnlockMillis = 0L,
            lastUsageMillis = 0L,
            lastCheckMillis = 0L,
            lastEscalationMillis = 0L,
            lastAlertMillis = 0L
        )
    )

    fun updateSettings(transform: (MonitoringSettings) -> MonitoringSettings) {
        viewModelScope.launch {
            settingsStore.updateSettings(transform)
        }
    }

    fun updateLastUnlock(millis: Long) {
        viewModelScope.launch {
            settingsStore.updateLastUnlock(millis)
        }
    }
}




