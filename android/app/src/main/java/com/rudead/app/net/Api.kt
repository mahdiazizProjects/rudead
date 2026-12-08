package com.rudead.app.net

import com.rudead.app.BuildConfig
import com.rudead.app.data.LocalState
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

class ApiException(val code: Int, message: String) : IOException(message)

data class Keeper(val id: String, val name: String, val email: String, val status: String)
data class Watched(val uid: String, val name: String, val lastHumanAt: Long, val windowHours: Int, val stage: Int)
data class Me(val stage: Int, val lastHumanAt: Long, val contacts: List<Keeper>, val watching: List<Watched>)

/** Thin client for the Cloud Functions API. Every call is a few hundred bytes of JSON. */
object Api {
    private fun call(method: String, path: String, body: JSONObject?, auth: LocalState?): JSONObject {
        val conn = URL(BuildConfig.API_BASE.trimEnd('/') + path).openConnection() as HttpURLConnection
        try {
            conn.requestMethod = if (method == "PATCH") "POST" else method
            if (method == "PATCH") conn.setRequestProperty("X-HTTP-Method-Override", "PATCH")
            conn.connectTimeout = 15_000
            conn.readTimeout = 20_000
            conn.setRequestProperty("Content-Type", "application/json")
            if (auth?.registered == true) conn.setRequestProperty("Authorization", "Bearer ${auth.uid}.${auth.token}")
            if (body != null) {
                conn.doOutput = true
                conn.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val code = conn.responseCode
            val text = (if (code in 200..299) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: "{}"
            if (code !in 200..299) throw ApiException(code, text)
            return JSONObject(text.ifBlank { "{}" })
        } finally {
            conn.disconnect()
        }
    }

    suspend fun register(
        name: String, email: String, tz: String, windowHours: Int, faith: Boolean,
        contacts: List<Pair<String, String>>, fcmToken: String?,
    ): Pair<String, String> = withContext(Dispatchers.IO) {
        val body = JSONObject()
            .put("name", name).put("email", email).put("tz", tz).put("windowHours", windowHours).put("faith", faith)
            .put("fcmToken", fcmToken ?: JSONObject.NULL)
            .put("contacts", JSONArray(contacts.map { JSONObject().put("name", it.first).put("email", it.second) }))
        val r = call("POST", "/v1/register", body, null)
        r.getString("uid") to r.getString("token")
    }

    suspend fun heartbeat(s: LocalState, battery: Int?, charging: Boolean?) = withContext(Dispatchers.IO) {
        val body = JSONObject().put("lastHumanAt", s.lastHumanAt)
        battery?.let { body.put("battery", it) }
        charging?.let { body.put("charging", it) }
        s.fcmToken?.let { body.put("fcmToken", it) }
        call("POST", "/v1/heartbeat", body, s)
    }

    /** kind: "ok", "hard" (OK but a hard day) or "help". */
    suspend fun checkIn(s: LocalState, kind: String) = withContext(Dispatchers.IO) {
        call("POST", "/v1/checkin", JSONObject().put("kind", kind), s)
    }

    suspend fun me(s: LocalState): Me = withContext(Dispatchers.IO) {
        val r = call("GET", "/v1/me", null, s)
        val cs = r.optJSONArray("contacts") ?: JSONArray()
        val ws = r.optJSONArray("watching") ?: JSONArray()
        Me(
            stage = r.optInt("stage"),
            lastHumanAt = r.optLong("lastHumanAt"),
            contacts = (0 until cs.length()).map { i ->
                cs.getJSONObject(i).let { Keeper(it.getString("id"), it.getString("name"), it.getString("email"), it.getString("status")) }
            },
            watching = (0 until ws.length()).map { i ->
                ws.getJSONObject(i).let { Watched(it.getString("uid"), it.getString("name"), it.getLong("lastHumanAt"), it.getInt("windowHours"), it.getInt("stage")) }
            },
        )
    }

    suspend fun addKeeper(s: LocalState, name: String, email: String) = withContext(Dispatchers.IO) {
        call("POST", "/v1/contacts", JSONObject().put("name", name).put("email", email), s)
    }

    suspend fun removeKeeper(s: LocalState, id: String) = withContext(Dispatchers.IO) { call("DELETE", "/v1/contacts/$id", null, s) }

    suspend fun settings(s: LocalState, fields: JSONObject) = withContext(Dispatchers.IO) { call("PATCH", "/v1/settings", fields, s) }

    suspend fun pray(s: LocalState, personUid: String) = withContext(Dispatchers.IO) {
        call("POST", "/v1/pray", JSONObject().put("personUid", personUid), s)
    }

    suspend fun deleteAccount(s: LocalState) = withContext(Dispatchers.IO) { call("DELETE", "/v1/me", null, s) }
}
