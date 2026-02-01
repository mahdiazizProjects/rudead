package com.rudead.app.monitor

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build

object NotificationChannels {
    const val STATUS_CHANNEL = "rudead_status"
    const val ALERT_CHANNEL = "rudead_alerts"

    fun ensure(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val status = NotificationChannel(
            STATUS_CHANNEL,
            "Monitoring status",
            NotificationManager.IMPORTANCE_LOW
        ).apply { description = "Routine monitoring updates" }
        val alerts = NotificationChannel(
            ALERT_CHANNEL,
            "Critical alerts",
            NotificationManager.IMPORTANCE_HIGH
        ).apply { description = "Inactivity alerts and escalations" }
        manager.createNotificationChannel(status)
        manager.createNotificationChannel(alerts)
    }
}




