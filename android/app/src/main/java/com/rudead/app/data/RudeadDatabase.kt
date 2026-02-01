package com.rudead.app.data

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [Contact::class],
    version = 1,
    exportSchema = false
)
abstract class RudeadDatabase : RoomDatabase() {
    abstract fun contactDao(): ContactDao

    companion object {
        @Volatile
        private var INSTANCE: RudeadDatabase? = null

        fun get(context: Context): RudeadDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    RudeadDatabase::class.java,
                    "rudead.db"
                ).build()
                INSTANCE = instance
                instance
            }
        }
    }
}




