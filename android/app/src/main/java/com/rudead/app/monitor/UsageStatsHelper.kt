package com.rudead.app.monitor

import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.Context

object UsageStatsHelper {
    fun getLastUsedTime(context: Context): Long {
        val manager = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val end = System.currentTimeMillis()
        val start = end - 1000L * 60 * 60 * 24 * 7
        val events = manager.queryEvents(start, end)
        val event = UsageEvents.Event()
        var lastForeground = 0L
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            if (event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                if (event.timeStamp > lastForeground) {
                    lastForeground = event.timeStamp
                }
            }
        }
        return lastForeground
    }
}




