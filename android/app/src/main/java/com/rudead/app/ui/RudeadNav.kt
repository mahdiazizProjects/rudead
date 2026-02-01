package com.rudead.app.ui

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.Home
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.Icon
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.res.stringResource
import androidx.navigation.NavDestination.Companion.hierarchy
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.compose.composable
import com.rudead.app.R
import com.rudead.app.ui.screens.ContactsScreen
import com.rudead.app.ui.screens.SettingsScreen
import com.rudead.app.ui.screens.StatusScreen
import com.rudead.app.viewmodel.ContactsViewModel
import com.rudead.app.viewmodel.SettingsViewModel

private sealed class NavItem(
    val route: String,
    val labelRes: Int,
    val icon: @Composable () -> Unit
) {
    object Status : NavItem("status", R.string.nav_status, { Icon(Icons.Default.Home, null) })
    object Contacts : NavItem("contacts", R.string.nav_contacts, { Icon(Icons.Default.Favorite, null) })
    object Settings : NavItem("settings", R.string.nav_settings, { Icon(Icons.Default.Settings, null) })
}

@Composable
fun RudeadNav(
    settingsViewModel: SettingsViewModel,
    contactsViewModel: ContactsViewModel
) {
    val navController = rememberNavController()
    val items = listOf(NavItem.Status, NavItem.Contacts, NavItem.Settings)
    val navBackStackEntry by navController.currentBackStackEntryAsState()
    val currentDestination = navBackStackEntry?.destination

    Scaffold(
        bottomBar = {
            NavigationBar {
                items.forEach { item ->
                    val selected = currentDestination?.hierarchy?.any { it.route == item.route } == true
                    NavigationBarItem(
                        selected = selected,
                        onClick = { navController.navigate(item.route) },
                        icon = item.icon,
                        label = { Text(stringResource(item.labelRes)) }
                    )
                }
            }
        }
    ) { padding ->
        NavHost(
            navController = navController,
            startDestination = NavItem.Status.route
        ) {
            composable(NavItem.Status.route) {
                StatusScreen(
                    settingsViewModel = settingsViewModel,
                    paddingValues = padding
                )
            }
            composable(NavItem.Contacts.route) {
                ContactsScreen(
                    contactsViewModel = contactsViewModel,
                    paddingValues = padding
                )
            }
            composable(NavItem.Settings.route) {
                SettingsScreen(
                    settingsViewModel = settingsViewModel,
                    paddingValues = padding
                )
            }
        }
    }
}

