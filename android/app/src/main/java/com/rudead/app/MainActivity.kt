package com.rudead.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.lifecycle.viewmodel.compose.viewModel
import com.rudead.app.ui.RudeadNav
import com.rudead.app.ui.theme.RudeadTheme
import com.rudead.app.viewmodel.ContactsViewModel
import com.rudead.app.viewmodel.ContactsViewModelFactory
import com.rudead.app.viewmodel.SettingsViewModel
import com.rudead.app.viewmodel.SettingsViewModelFactory

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val app = application as RudeadApp
        setContent {
            RudeadTheme {
                Surface(color = MaterialTheme.colorScheme.background) {
                    RudeadAppRoot(app)
                }
            }
        }
    }
}

@Composable
private fun RudeadAppRoot(app: RudeadApp) {
    val settingsViewModel: SettingsViewModel = viewModel(
        factory = remember { SettingsViewModelFactory(app.container.settingsStore) }
    )
    val contactsViewModel: ContactsViewModel = viewModel(
        factory = remember { ContactsViewModelFactory(app.container.contactRepository) }
    )
    RudeadNav(
        settingsViewModel = settingsViewModel,
        contactsViewModel = contactsViewModel
    )
}

