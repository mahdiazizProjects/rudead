package com.rudead.app.ui.util

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import kotlin.math.max

private val formatter = DateTimeFormatter.ofPattern("MMM d, HH:mm")

fun formatEpoch(millis: Long): String {
    if (millis <= 0L) return "Never"
    val dateTime = Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault())
    return formatter.format(dateTime)
}

fun formatDuration(millis: Long): String {
    if (millis <= 0L) return "Just now"
    val totalMinutes = max(0, millis / 60000)
    val hours = totalMinutes / 60
    val minutes = totalMinutes % 60
    return when {
        hours > 0 && minutes > 0 -> "${hours}h ${minutes}m"
        hours > 0 -> "${hours}h"
        else -> "${minutes}m"
    }
}




