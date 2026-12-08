package com.rudead.app.push

import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import com.rudead.app.data.Store
import com.rudead.app.notify.Notify
import com.rudead.app.presence.Heartbeat
import com.rudead.app.presence.Presence
import kotlinx.coroutines.runBlocking

/** Messages from the server. All are data-only, so the app decides what to show. */
class PushService : FirebaseMessagingService() {
    override fun onMessageReceived(message: RemoteMessage) {
        val d = message.data
        val store = Store(applicationContext)
        // Any wake-up is a chance to see whether a person is using the phone right now.
        if (Presence.humanNow(applicationContext)) runBlocking { store.markHuman() }
        when (d["kind"]) {
            "pulse" -> Heartbeat.soon(applicationContext, force = true)
            "nudge", "loud" -> {
                val name = runBlocking { store.now().name }
                Notify.youGood(applicationContext, name, d["hours"]?.toIntOrNull() ?: 0, loud = d["kind"] == "loud")
                Heartbeat.soon(applicationContext, force = true)
            }
            "prayed" -> Notify.circle(applicationContext, "${d["by"] ?: "Someone"} prayed for you today", "You are not alone. “God sets the lonely in families.” Psalm 68:6")
            "resolved" -> Notify.circle(applicationContext, "${d["by"] ?: "Your circle"}", "Welcome back. You were missed.")
        }
    }

    override fun onNewToken(token: String) {
        runBlocking { Store(applicationContext).setFcmToken(token) }
        Heartbeat.soon(applicationContext, force = true)
    }
}
