package com.rudead.app.ui

import android.os.Bundle
import android.os.PowerManager
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.core.app.NotificationManagerCompat
import com.rudead.app.ui.screens.Health
import com.rudead.app.ui.screens.HomeScreen
import com.rudead.app.ui.screens.SettingsScreen
import com.rudead.app.ui.screens.SetupScreen
import com.rudead.app.ui.screens.StreetScreen
import com.rudead.app.ui.theme.K
import com.rudead.app.ui.theme.KeeperTheme

class MainActivity : ComponentActivity() {
    private val vm: KeeperViewModel by viewModels()
    private var health by mutableStateOf(Health(notifications = true, batteryUnrestricted = true))

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            KeeperTheme {
                val s by vm.local.collectAsState()
                var tab by rememberSaveable { mutableIntStateOf(0) }
                val st = s
                when {
                    st == null -> Box(Modifier.fillMaxSize())
                    !st.registered -> Scaffold(containerColor = K.Night) { pad ->
                        Box(Modifier.padding(pad)) { SetupScreen(vm) { tab = 0; refreshHealth() } }
                    }
                    else -> Scaffold(
                        containerColor = K.Night,
                        bottomBar = {
                            NavigationBar(containerColor = K.Night) {
                                listOf("Lantern", "Street", "Settings").forEachIndexed { i, label ->
                                    NavigationBarItem(
                                        selected = tab == i, onClick = { tab = i },
                                        icon = { Text(listOf("▲", "•••", "⚙")[i]) }, label = { Text(label) },
                                        colors = NavigationBarItemDefaults.colors(selectedTextColor = K.Amber, selectedIconColor = K.OnAmber, indicatorColor = K.Amber, unselectedTextColor = K.Quiet, unselectedIconColor = K.Quiet),
                                    )
                                }
                            }
                        },
                    ) { pad ->
                        Box(Modifier.padding(pad)) {
                            when (tab) {
                                0 -> HomeScreen(vm, health.ok) { tab = 2 }
                                1 -> StreetScreen(vm)
                                else -> SettingsScreen(vm, health) { tab = 0 }
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        refreshHealth()
        vm.appOpened()
    }

    private fun refreshHealth() {
        val pm = getSystemService(PowerManager::class.java)
        health = Health(
            notifications = NotificationManagerCompat.from(this).areNotificationsEnabled(),
            batteryUnrestricted = pm.isIgnoringBatteryOptimizations(packageName),
        )
    }
}
