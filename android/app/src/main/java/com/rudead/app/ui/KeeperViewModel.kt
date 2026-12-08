package com.rudead.app.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.rudead.app.data.LocalState
import com.rudead.app.data.Store
import com.rudead.app.net.Api
import com.rudead.app.net.Me
import com.rudead.app.notify.CheckIns
import com.rudead.app.presence.Heartbeat
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.time.ZoneId

class KeeperViewModel(app: Application) : AndroidViewModel(app) {
    private val store = Store(app)

    val local: StateFlow<LocalState?> = store.state.stateIn(viewModelScope, SharingStarted.Eagerly, null)

    private val _me = MutableStateFlow<Me?>(null)
    val me: StateFlow<Me?> = _me.asStateFlow()

    private val _busy = MutableStateFlow(false)
    val busy: StateFlow<Boolean> = _busy.asStateFlow()

    private val _error = MutableStateFlow<String?>(null)
    val error: StateFlow<String?> = _error.asStateFlow()

    fun clearError() { _error.value = null }

    private fun work(block: suspend () -> Unit) {
        viewModelScope.launch {
            _busy.value = true
            try {
                block()
            } catch (e: Exception) {
                _error.value = "Couldn't reach Keeper. Check your connection and try again."
            } finally {
                _busy.value = false
            }
        }
    }

    /** Opening the app is itself a sign of life. */
    fun appOpened() {
        viewModelScope.launch { store.markHuman() }
        Heartbeat.soon(getApplication())
        refresh()
    }

    fun refresh() {
        viewModelScope.launch {
            val s = store.now()
            if (s.registered) runCatching { Api.me(s) }.onSuccess { _me.value = it }
        }
    }

    fun register(name: String, email: String, windowHours: Int, keepers: List<Pair<String, String>>, onDone: () -> Unit) = work {
        val s = store.now()
        val (uid, token) = Api.register(name, email, ZoneId.systemDefault().id, windowHours, s.faith, keepers, s.fcmToken)
        store.saveAccount(uid, token, name, email, windowHours)
        store.markHuman()
        Heartbeat.schedule(getApplication())
        Heartbeat.soon(getApplication(), force = true)
        refresh()
        onDone()
    }

    fun checkIn(kind: String) {
        CheckIns.record(getApplication(), kind)
        Heartbeat.soon(getApplication())
    }

    fun addKeeper(name: String, email: String) = work {
        Api.addKeeper(store.now(), name.trim(), email.trim())
        refresh()
    }

    fun removeKeeper(id: String) = work {
        Api.removeKeeper(store.now(), id)
        refresh()
    }

    fun pray(uid: String, onDone: () -> Unit) = work {
        Api.pray(store.now(), uid)
        onDone()
    }

    fun setWindow(hours: Int) = work {
        store.setWindow(hours)
        Api.settings(store.now(), JSONObject().put("windowHours", hours))
    }

    fun setAway(hours: Int) = work {
        val until = if (hours <= 0) 0L else System.currentTimeMillis() + hours * 3_600_000L
        store.setAway(until)
        Api.settings(store.now(), JSONObject().put("awayUntil", if (until == 0L) JSONObject.NULL else until))
    }

    fun setFaith(on: Boolean) = work {
        store.setFaith(on)
        if (store.now().registered) Api.settings(store.now(), JSONObject().put("faith", on))
    }

    fun deleteEverything(onDone: () -> Unit) = work {
        val s = store.now()
        if (s.registered) Api.deleteAccount(s)
        Heartbeat.cancel(getApplication())
        store.clear()
        _me.value = null
        onDone()
    }
}
