package com.rudead.app.monitor

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.rudead.app.data.SettingsStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (Intent.ACTION_BOOT_COMPLETED != intent.action) return
        val pending = goAsync()
        CoroutineScope(Dispatchers.Default).launch {
            MonitoringScheduler.scheduleIfEnabled(context, SettingsStore(context))
            pending.finish()
        }
    }
}




