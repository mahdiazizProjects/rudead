package com.rudead.app.data

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore: DataStore<Preferences> by preferencesDataStore(name = "rudead_settings")

data class MonitoringSettings(
    val inactivityThresholdHours: Int,
    val gracePeriodMinutes: Int,
    val checkIntervalHours: Int,
    val smsEnabled: Boolean,
    val notificationsEnabled: Boolean,
    val monitoringEnabled: Boolean
)

data class MonitoringState(
    val lastUnlockMillis: Long,
    val lastUsageMillis: Long,
    val lastCheckMillis: Long,
    val lastEscalationMillis: Long,
    val lastAlertMillis: Long
)

class SettingsStore(private val context: Context) {
    private val keys = Keys

    val settingsFlow: Flow<MonitoringSettings> = context.dataStore.data.map { prefs ->
        MonitoringSettings(
            inactivityThresholdHours = prefs[keys.INACTIVITY_THRESHOLD_HOURS] ?: 12,
            gracePeriodMinutes = prefs[keys.GRACE_PERIOD_MINUTES] ?: 30,
            checkIntervalHours = prefs[keys.CHECK_INTERVAL_HOURS] ?: 6,
            smsEnabled = prefs[keys.SMS_ENABLED] ?: true,
            notificationsEnabled = prefs[keys.NOTIFICATIONS_ENABLED] ?: true,
            monitoringEnabled = prefs[keys.MONITORING_ENABLED] ?: false
        )
    }

    val stateFlow: Flow<MonitoringState> = context.dataStore.data.map { prefs ->
        MonitoringState(
            lastUnlockMillis = prefs[keys.LAST_UNLOCK_MILLIS] ?: 0L,
            lastUsageMillis = prefs[keys.LAST_USAGE_MILLIS] ?: 0L,
            lastCheckMillis = prefs[keys.LAST_CHECK_MILLIS] ?: 0L,
            lastEscalationMillis = prefs[keys.LAST_ESCALATION_MILLIS] ?: 0L,
            lastAlertMillis = prefs[keys.LAST_ALERT_MILLIS] ?: 0L
        )
    }

    suspend fun updateSettings(transform: (MonitoringSettings) -> MonitoringSettings) {
        context.dataStore.edit { prefs ->
            val current = MonitoringSettings(
                inactivityThresholdHours = prefs[keys.INACTIVITY_THRESHOLD_HOURS] ?: 12,
                gracePeriodMinutes = prefs[keys.GRACE_PERIOD_MINUTES] ?: 30,
                checkIntervalHours = prefs[keys.CHECK_INTERVAL_HOURS] ?: 6,
                smsEnabled = prefs[keys.SMS_ENABLED] ?: true,
                notificationsEnabled = prefs[keys.NOTIFICATIONS_ENABLED] ?: true,
                monitoringEnabled = prefs[keys.MONITORING_ENABLED] ?: false
            )
            val updated = transform(current)
            prefs[keys.INACTIVITY_THRESHOLD_HOURS] = updated.inactivityThresholdHours
            prefs[keys.GRACE_PERIOD_MINUTES] = updated.gracePeriodMinutes
            prefs[keys.CHECK_INTERVAL_HOURS] = updated.checkIntervalHours
            prefs[keys.SMS_ENABLED] = updated.smsEnabled
            prefs[keys.NOTIFICATIONS_ENABLED] = updated.notificationsEnabled
            prefs[keys.MONITORING_ENABLED] = updated.monitoringEnabled
        }
    }

    suspend fun updateLastUnlock(millis: Long) {
        context.dataStore.edit { prefs ->
            prefs[keys.LAST_UNLOCK_MILLIS] = millis
        }
    }

    suspend fun updateLastUsage(millis: Long) {
        context.dataStore.edit { prefs ->
            prefs[keys.LAST_USAGE_MILLIS] = millis
        }
    }

    suspend fun updateLastCheck(millis: Long) {
        context.dataStore.edit { prefs ->
            prefs[keys.LAST_CHECK_MILLIS] = millis
        }
    }

    suspend fun updateLastEscalation(millis: Long) {
        context.dataStore.edit { prefs ->
            prefs[keys.LAST_ESCALATION_MILLIS] = millis
        }
    }

    suspend fun updateLastAlert(millis: Long) {
        context.dataStore.edit { prefs ->
            prefs[keys.LAST_ALERT_MILLIS] = millis
        }
    }

    private object Keys {
        val INACTIVITY_THRESHOLD_HOURS = intPreferencesKey("inactivity_threshold_hours")
        val GRACE_PERIOD_MINUTES = intPreferencesKey("grace_period_minutes")
        val CHECK_INTERVAL_HOURS = intPreferencesKey("check_interval_hours")
        val SMS_ENABLED = booleanPreferencesKey("sms_enabled")
        val NOTIFICATIONS_ENABLED = booleanPreferencesKey("notifications_enabled")
        val MONITORING_ENABLED = booleanPreferencesKey("monitoring_enabled")

        val LAST_UNLOCK_MILLIS = longPreferencesKey("last_unlock_millis")
        val LAST_USAGE_MILLIS = longPreferencesKey("last_usage_millis")
        val LAST_CHECK_MILLIS = longPreferencesKey("last_check_millis")
        val LAST_ESCALATION_MILLIS = longPreferencesKey("last_escalation_millis")
        val LAST_ALERT_MILLIS = longPreferencesKey("last_alert_millis")
    }
}




