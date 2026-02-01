package com.rudead.app.data

import kotlinx.coroutines.flow.Flow

class ContactRepository(private val dao: ContactDao) {
    fun observeContacts(): Flow<List<Contact>> = dao.observeContacts()

    suspend fun upsert(contact: Contact): Long {
        return if (contact.id == 0L) {
            dao.insert(contact)
        } else {
            dao.update(contact)
            contact.id
        }
    }

    suspend fun delete(contact: Contact) {
        dao.delete(contact)
    }

    suspend fun getActive(): List<Contact> = dao.getActiveContacts()
}




