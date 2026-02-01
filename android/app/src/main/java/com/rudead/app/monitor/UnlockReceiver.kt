package com.rudead.app.monitor

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.rudead.app.data.SettingsStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class UnlockReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (Intent.ACTION_USER_PRESENT != intent.action) return
        val pending = goAsync()
        CoroutineScope(Dispatchers.Default).launch {
            SettingsStore(context).updateLastUnlock(System.currentTimeMillis())
            pending.finish()
        }
    }
}




