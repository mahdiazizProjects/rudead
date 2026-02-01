package com.rudead.app.monitor

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.rudead.app.data.RudeadDatabase
import com.rudead.app.data.SettingsStore
import kotlinx.coroutines.flow.first
import kotlin.math.max

class InactivityWorker(
    private val appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val settingsStore = SettingsStore(appContext)
        val settings = settingsStore.settingsFlow.first()
        if (!settings.monitoringEnabled) {
            return Result.success()
        }

        val now = System.currentTimeMillis()
        settingsStore.updateLastCheck(now)

        val lastUsage = if (UsageAccess.hasUsageAccess(appContext)) {
            UsageStatsHelper.getLastUsedTime(appContext)
        } else {
            0L
        }
        if (lastUsage > 0) {
            settingsStore.updateLastUsage(lastUsage)
        }

        val state = settingsStore.stateFlow.first()
        val lastActive = max(state.lastUnlockMillis, max(state.lastUsageMillis, lastUsage))
        val inactivityMillis = now - lastActive
        val thresholdMillis = settings.inactivityThresholdHours * 60L * 60L * 1000L
        val graceMillis = settings.gracePeriodMinutes * 60L * 1000L

        val notifier = AlertNotifier(appContext)
        if (!UsageAccess.hasUsageAccess(appContext)) {
            notifier.notifyStatus(
                "Usage access missing",
                "Grant usage access so Rudead can detect inactivity."
            )
            return Result.success()
        }

        if (inactivityMillis < thresholdMillis) {
            notifier.notifyStatus("All good", "Last activity ${inactivityMillis / 3600000}h ago.")
            return Result.success()
        }

        val shouldAlertUser = now - state.lastAlertMillis > graceMillis
        if (settings.notificationsEnabled && shouldAlertUser) {
            notifier.notifyUser(
                "We haven't seen you",
                "No activity for ${settings.inactivityThresholdHours}h. Please check in."
            )
            settingsStore.updateLastAlert(now)
        }

        val shouldEscalate = inactivityMillis >= thresholdMillis + graceMillis &&
            now - state.lastEscalationMillis > graceMillis
        if (shouldEscalate) {
            if (settings.smsEnabled) {
                val contacts = RudeadDatabase.get(appContext).contactDao().getActiveContacts()
                if (contacts.isNotEmpty()) {
                    notifier.sendSmsAlerts(
                        contacts,
                        "Rudead alert: No phone activity detected for ${settings.inactivityThresholdHours}h. Please check on them."
                    )
                }
            }
            settingsStore.updateLastEscalation(now)
            if (settings.notificationsEnabled) {
                notifier.notifyUser(
                    "Escalation sent",
                    "Trusted contacts have been notified."
                )
            }
        }

        return Result.success()
    }
}




