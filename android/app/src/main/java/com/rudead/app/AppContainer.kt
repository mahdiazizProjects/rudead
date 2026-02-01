package com.rudead.app

import android.content.Context
import com.rudead.app.data.ContactRepository
import com.rudead.app.data.RudeadDatabase
import com.rudead.app.data.SettingsStore

class AppContainer(context: Context) {
    private val database = RudeadDatabase.get(context)
    val contactRepository = ContactRepository(database.contactDao())
    val settingsStore = SettingsStore(context)
}




