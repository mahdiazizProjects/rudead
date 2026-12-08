package com.rudead.app.presence

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.PowerManager
import androidx.core.content.ContextCompat
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.OutOfQuotaPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.rudead.app.data.Store
import com.rudead.app.net.Api
import com.rudead.app.net.ApiException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit

/**
 * Proof of life without special permissions. The phone counts as "touched by a person" when
 * its screen is on AND it is unlocked. Notifications can light the screen, but they never unlock it.
 */
object Presence {
    fun humanNow(ctx: Context): Boolean {
        val pm = ctx.getSystemService(PowerManager::class.java)
        val km = ctx.getSystemService(KeyguardManager::class.java)
        return pm.isInteractive && !km.isDeviceLocked
    }

    /** Battery level 0-100 and whether it is charging. Sticky broadcast: no permission needed. */
    fun battery(ctx: Context): Pair<Int?, Boolean?> {
        val i = ctx.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED)) ?: return null to null
        val level = i.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
        val scale = i.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
        val status = i.getIntExtra(BatteryManager.EXTRA_STATUS, -1)
        val pct = if (level >= 0 && scale > 0) level * 100 / scale else null
        val charging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL
        return pct to charging
    }

    private var listening = false

    /**
     * Catches unlocks while the app's process is alive. The manifest cannot register these
     * broadcasts on Android 8+, so this is registered in code from Application.onCreate.
     */
    fun listen(app: Context) {
        if (listening) return
        listening = true
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(c: Context, intent: Intent) {
                if (intent.action == Intent.ACTION_USER_PRESENT || humanNow(c)) {
                    val pending = goAsync()
                    CoroutineScope(SupervisorJob() + Dispatchers.Default).launch {
                        try {
                            Store(c).markHuman()
                            Heartbeat.soon(c)
                        } finally {
                            pending.finish()
                        }
                    }
                }
            }
        }
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_USER_PRESENT)
            addAction(Intent.ACTION_SCREEN_ON)
        }
        ContextCompat.registerReceiver(app, receiver, filter, ContextCompat.RECEIVER_NOT_EXPORTED)
    }
}

object Heartbeat {
    private const val PERIODIC = "keeper_heartbeat"
    private const val SOON = "keeper_heartbeat_soon"
    private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Every 15 minutes (Android's minimum). Doze may stretch this; the server's pushes fill the gaps. */
    fun schedule(ctx: Context) {
        val req = PeriodicWorkRequestBuilder<HeartbeatWorker>(15, TimeUnit.MINUTES)
            .setConstraints(net)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 1, TimeUnit.MINUTES)
            .build()
        WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(PERIODIC, ExistingPeriodicWorkPolicy.KEEP, req)
    }

    /** Send one soon (after an unlock, a tap or a server pulse). Duplicates collapse into one. */
    fun soon(ctx: Context, force: Boolean = false) {
        val req = OneTimeWorkRequestBuilder<HeartbeatWorker>()
            .setConstraints(net)
            .setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST)
            .setInputData(workDataOf("force" to force))
            .build()
        WorkManager.getInstance(ctx).enqueueUniqueWork(SOON, ExistingWorkPolicy.KEEP, req)
    }

    fun cancel(ctx: Context) {
        WorkManager.getInstance(ctx).cancelUniqueWork(PERIODIC)
        WorkManager.getInstance(ctx).cancelUniqueWork(SOON)
    }
}

class HeartbeatWorker(ctx: Context, params: WorkerParameters) : CoroutineWorker(ctx, params) {
    override suspend fun doWork(): Result {
        val store = Store(applicationContext)
        if (Presence.humanNow(applicationContext)) store.markHuman()
        val s = store.now()
        if (!s.registered) return Result.success()

        val now = System.currentTimeMillis()
        val newHuman = s.lastHumanAt > s.lastSentHumanAt
        val due = now - s.lastHeartbeatAt > 55 * 60_000L
        if (!newHuman && !due && !inputData.getBoolean("force", false)) return Result.success()

        val (battery, charging) = Presence.battery(applicationContext)
        return try {
            Api.heartbeat(s, battery, charging)
            store.markSent(s.lastHumanAt, now)
            Result.success()
        } catch (e: ApiException) {
            if (e.code == 401) Result.failure() else Result.retry()
        } catch (e: Exception) {
            Result.retry()
        }
    }
}

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        Heartbeat.schedule(context)
        Heartbeat.soon(context, force = true)
    }
}
