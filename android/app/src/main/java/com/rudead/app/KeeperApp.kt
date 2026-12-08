package com.rudead.app

import android.app.Application
import com.google.firebase.FirebaseApp
import com.google.firebase.messaging.FirebaseMessaging
import com.rudead.app.data.Store
import com.rudead.app.notify.Notify
import com.rudead.app.presence.Heartbeat
import com.rudead.app.presence.Presence
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch

class KeeperApp : Application() {
    val scope = CoroutineScope(SupervisorJob() + Dispatchers.Default)

    override fun onCreate() {
        super.onCreate()
        Notify.channels(this)
        Presence.listen(this)
        Heartbeat.schedule(this)
        // Push works only when app/google-services.json is present; without it the app still runs.
        val firebaseReady = FirebaseApp.getApps(this).isNotEmpty() || runCatching { FirebaseApp.initializeApp(this) }.getOrNull() != null
        if (firebaseReady) {
            runCatching {
                FirebaseMessaging.getInstance().token.addOnSuccessListener { t ->
                    scope.launch { Store(this@KeeperApp).setFcmToken(t) }
                }
            }
        }
    }
}
