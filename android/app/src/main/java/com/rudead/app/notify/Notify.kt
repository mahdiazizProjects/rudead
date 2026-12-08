package com.rudead.app.notify

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.service.quicksettings.TileService
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.rudead.app.R
import com.rudead.app.data.Store
import com.rudead.app.net.Api
import com.rudead.app.presence.Heartbeat
import com.rudead.app.ui.MainActivity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit

object Notify {
    const val CH_CHECK = "check"
    const val CH_ALARM = "alarm"
    const val CH_CIRCLE = "circle"
    private const val ID_CHECK = 10

    fun channels(ctx: Context) {
        val nm = ctx.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(NotificationChannel(CH_CHECK, "You good? check-ins", NotificationManager.IMPORTANCE_HIGH))
        nm.createNotificationChannel(
            NotificationChannel(CH_ALARM, "Loud check (before your circle is asked)", NotificationManager.IMPORTANCE_HIGH).apply {
                setSound(
                    RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM),
                    AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).build(),
                )
                enableVibration(true)
            },
        )
        nm.createNotificationChannel(NotificationChannel(CH_CIRCLE, "Your circle", NotificationManager.IMPORTANCE_DEFAULT))
    }

    private fun action(ctx: Context, kind: String, req: Int) = PendingIntent.getBroadcast(
        ctx, req, Intent(ctx, ActionReceiver::class.java).putExtra("kind", kind),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
    )

    private fun openApp(ctx: Context) = PendingIntent.getActivity(
        ctx, 0, Intent(ctx, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE,
    )

    /** "You good?" with one-tap answers. loud = alarm channel, sent just before the circle is asked. */
    fun youGood(ctx: Context, name: String, hours: Int, loud: Boolean) {
        val n = NotificationCompat.Builder(ctx, if (loud) CH_ALARM else CH_CHECK)
            .setSmallIcon(R.drawable.ic_flame)
            .setContentTitle(if (name.isBlank()) "You good?" else "You good, $name?")
            .setContentText(
                if (loud) "No answer yet. Your circle will be asked soon. One tap keeps your lantern lit."
                else "Your lantern is burning low: no phone use for $hours hours. One tap keeps it lit.",
            )
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(if (loud) NotificationCompat.CATEGORY_ALARM else NotificationCompat.CATEGORY_REMINDER)
            .setContentIntent(openApp(ctx))
            .setAutoCancel(true)
            .addAction(0, "I'm OK", action(ctx, "ok", 1))
            .addAction(0, "Hard day", action(ctx, "hard", 2))
            .addAction(0, "Need help", action(ctx, "help", 3))
            .build()
        post(ctx, ID_CHECK, n)
    }

    fun circle(ctx: Context, title: String, text: String) {
        val n = NotificationCompat.Builder(ctx, CH_CIRCLE)
            .setSmallIcon(R.drawable.ic_flame)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(openApp(ctx))
            .setAutoCancel(true)
            .build()
        post(ctx, (System.currentTimeMillis() % 100000).toInt() + 100, n)
    }

    fun clearCheck(ctx: Context) = NotificationManagerCompat.from(ctx).cancel(ID_CHECK)

    private fun post(ctx: Context, id: Int, n: android.app.Notification) {
        try {
            NotificationManagerCompat.from(ctx).notify(id, n)
        } catch (_: SecurityException) {
            // Notifications are off. The Settings screen shows this as "Needs a fix".
        }
    }
}

/** Records a check-in locally at once, then tells the server reliably (retries until it gets through). */
object CheckIns {
    fun record(ctx: Context, kind: String) {
        CoroutineScope(SupervisorJob() + Dispatchers.Default).launch {
            Store(ctx).markHuman()
            Notify.clearCheck(ctx)
            val req = OneTimeWorkRequestBuilder<CheckInWorker>()
                .setInputData(workDataOf("kind" to kind))
                .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
                .setBackoffCriteria(androidx.work.BackoffPolicy.LINEAR, 30, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(ctx).enqueue(req)
        }
    }
}

class CheckInWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val s = Store(applicationContext).now()
        if (!s.registered) return Result.success()
        return try {
            Api.checkIn(s, inputData.getString("kind") ?: "ok")
            Store(applicationContext).markSent(s.lastHumanAt, System.currentTimeMillis())
            Result.success()
        } catch (e: Exception) {
            if (runAttemptCount < 20) Result.retry() else Result.failure()
        }
    }
}

class ActionReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        CheckIns.record(context, intent.getStringExtra("kind") ?: "ok")
    }
}

/** Quick Settings tile: one tap = "I'm OK". */
class CheckInTile : TileService() {
    override fun onClick() {
        CheckIns.record(applicationContext, "ok")
        Heartbeat.soon(applicationContext)
    }
}
