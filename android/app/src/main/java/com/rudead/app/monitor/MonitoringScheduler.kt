package com.rudead.app.monitor

import android.content.Context
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.rudead.app.data.SettingsStore
import kotlinx.coroutines.flow.first
import java.util.concurrent.TimeUnit

object MonitoringScheduler {
    private const val UNIQUE_WORK_NAME = "rudead_monitoring"

    suspend fun scheduleIfEnabled(context: Context, settingsStore: SettingsStore) {
        val settings = settingsStore.settingsFlow.first()
        if (settings.monitoringEnabled) {
            schedule(context, settings.checkIntervalHours)
        } else {
            WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_WORK_NAME)
        }
    }

    fun schedule(context: Context, intervalHours: Int) {
        val intervalMinutes = (intervalHours.coerceAtLeast(1) * 60).coerceAtLeast(15)
        val request = PeriodicWorkRequestBuilder<InactivityWorker>(
            intervalMinutes.toLong(),
            TimeUnit.MINUTES
        ).build()
        WorkManager.getInstance(context).enqueueUniquePeriodicWork(
            UNIQUE_WORK_NAME,
            ExistingPeriodicWorkPolicy.UPDATE,
            request
        )
    }

    fun cancel(context: Context) {
        WorkManager.getInstance(context).cancelUniqueWork(UNIQUE_WORK_NAME)
    }

    fun runImmediateCheck(context: Context) {
        val request = OneTimeWorkRequestBuilder<InactivityWorker>().build()
        WorkManager.getInstance(context).enqueue(request)
    }
}

