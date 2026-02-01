package com.rudead.app

import android.app.Application
import com.rudead.app.monitor.NotificationChannels
import com.rudead.app.monitor.MonitoringScheduler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class RudeadApp : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
        NotificationChannels.ensure(this)
        CoroutineScope(Dispatchers.Default).launch {
            MonitoringScheduler.scheduleIfEnabled(this@RudeadApp, container.settingsStore)
        }
    }
}




