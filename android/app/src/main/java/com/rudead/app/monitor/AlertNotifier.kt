package com.rudead.app.monitor

import android.Manifest
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.telephony.SmsManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import com.rudead.app.R
import com.rudead.app.data.Contact

class AlertNotifier(private val context: Context) {
    fun notifyUser(title: String, message: String) {
        val notification = NotificationCompat.Builder(context, NotificationChannels.ALERT_CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(message)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(1001, notification)
    }

    fun notifyStatus(title: String, message: String) {
        val notification = NotificationCompat.Builder(context, NotificationChannels.STATUS_CHANNEL)
            .setSmallIcon(R.drawable.ic_launcher_foreground)
            .setContentTitle(title)
            .setContentText(message)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(1002, notification)
    }

    fun sendSmsAlerts(contacts: List<Contact>, message: String) {
        if (!hasSmsPermission()) return
        val smsManager = SmsManager.getDefault()
        contacts.forEach { contact ->
            val phone = contact.phone?.trim().orEmpty()
            if (phone.isNotBlank()) {
                smsManager.sendTextMessage(phone, null, message, null, null)
            }
        }
    }

    private fun hasSmsPermission(): Boolean {
        return ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.SEND_SMS
        ) == PackageManager.PERMISSION_GRANTED
    }
}




