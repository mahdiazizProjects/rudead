package com.rudead.app.data

import android.content.Context
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.intPreferencesKey
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "keeper")

/** Everything the phone keeps. The server never receives more than name, emails and timestamps. */
data class LocalState(
    val uid: String?,
    val token: String?,
    val name: String,
    val email: String,
    val windowHours: Int,
    val sleepStart: String,
    val sleepEnd: String,
    val awayUntil: Long,
    val faith: Boolean,
    val lastHumanAt: Long,
    val lastSentHumanAt: Long,
    val lastHeartbeatAt: Long,
    val fcmToken: String?,
) {
    val registered get() = uid != null && token != null
}

class Store(private val context: Context) {
    private object K {
        val UID = stringPreferencesKey("uid")
        val TOKEN = stringPreferencesKey("token")
        val NAME = stringPreferencesKey("name")
        val EMAIL = stringPreferencesKey("email")
        val WINDOW = intPreferencesKey("window_hours")
        val SLEEP_START = stringPreferencesKey("sleep_start")
        val SLEEP_END = stringPreferencesKey("sleep_end")
        val AWAY_UNTIL = longPreferencesKey("away_until")
        val FAITH = booleanPreferencesKey("faith")
        val LAST_HUMAN = longPreferencesKey("last_human_at")
        val LAST_SENT_HUMAN = longPreferencesKey("last_sent_human_at")
        val LAST_HEARTBEAT = longPreferencesKey("last_heartbeat_at")
        val FCM = stringPreferencesKey("fcm_token")
    }

    val state: Flow<LocalState> = context.dataStore.data.map { it.toState() }

    suspend fun now(): LocalState = state.first()

    private fun Preferences.toState() = LocalState(
        uid = this[K.UID],
        token = this[K.TOKEN],
        name = this[K.NAME] ?: "",
        email = this[K.EMAIL] ?: "",
        windowHours = this[K.WINDOW] ?: 24,
        sleepStart = this[K.SLEEP_START] ?: "23:00",
        sleepEnd = this[K.SLEEP_END] ?: "07:00",
        awayUntil = this[K.AWAY_UNTIL] ?: 0L,
        faith = this[K.FAITH] ?: true,
        lastHumanAt = this[K.LAST_HUMAN] ?: 0L,
        lastSentHumanAt = this[K.LAST_SENT_HUMAN] ?: 0L,
        lastHeartbeatAt = this[K.LAST_HEARTBEAT] ?: 0L,
        fcmToken = this[K.FCM],
    )

    suspend fun saveAccount(uid: String, token: String, name: String, email: String, windowHours: Int) =
        context.dataStore.edit {
            it[K.UID] = uid; it[K.TOKEN] = token; it[K.NAME] = name; it[K.EMAIL] = email; it[K.WINDOW] = windowHours
        }

    suspend fun setWindow(hours: Int) = context.dataStore.edit { it[K.WINDOW] = hours }
    suspend fun setSleep(start: String, end: String) = context.dataStore.edit { it[K.SLEEP_START] = start; it[K.SLEEP_END] = end }
    suspend fun setAway(until: Long) = context.dataStore.edit { it[K.AWAY_UNTIL] = until }
    suspend fun setFaith(on: Boolean) = context.dataStore.edit { it[K.FAITH] = on }
    suspend fun setFcmToken(t: String) = context.dataStore.edit { it[K.FCM] = t }

    /** A person touched the phone. Only ever moves forward. */
    suspend fun markHuman(at: Long = System.currentTimeMillis()) = context.dataStore.edit {
        if (at > (it[K.LAST_HUMAN] ?: 0L)) it[K.LAST_HUMAN] = at
    }

    suspend fun markSent(humanAt: Long, at: Long) = context.dataStore.edit {
        it[K.LAST_SENT_HUMAN] = humanAt; it[K.LAST_HEARTBEAT] = at
    }

    suspend fun clear() = context.dataStore.edit { it.clear() }
}
