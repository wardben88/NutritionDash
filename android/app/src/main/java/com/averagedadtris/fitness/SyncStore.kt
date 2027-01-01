package com.averagedadtris.fitness

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.AtomicFile
import android.util.Base64
import org.json.JSONObject
import java.io.File
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Private app storage. No credentials, GPS tracks or personal records are committed to GitHub. */
class SyncStore(private val context: Context) {
    private val prefs = context.getSharedPreferences("sync_settings", Context.MODE_PRIVATE)
    private val alias = "fitness_dashboard_garmin_v1"
    var healthEnabled: Boolean
        get() = prefs.getBoolean("health_enabled", false)
        set(value) { prefs.edit().putBoolean("health_enabled", value).apply() }
    var autoEnabled: Boolean
        get() = prefs.getBoolean("auto_enabled", true)
        set(value) { prefs.edit().putBoolean("auto_enabled", value).apply() }
    val garminEnabled get() = prefs.contains("garmin_ciphertext")
    private fun secret(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return (ks.getKey(alias, null) as? SecretKey) ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            generateKey()
        }
    }
    fun saveKey(value: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secret())
        val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        prefs.edit().putString("garmin_ciphertext", Base64.encodeToString(encrypted, Base64.NO_WRAP))
            .putString("garmin_iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP)).commit()
    }
    fun readKey(): String? {
        val data = prefs.getString("garmin_ciphertext", null) ?: return null
        val iv = Base64.decode(prefs.getString("garmin_iv", "") ?: "", Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, secret(), GCMParameterSpec(128, iv))
        return cipher.doFinal(Base64.decode(data, Base64.NO_WRAP)).toString(Charsets.UTF_8)
    }
    fun clearKey() { prefs.edit().remove("garmin_ciphertext").remove("garmin_iv").apply() }
    val calendarEnabled get() = prefs.contains("calendar_ciphertext")
    fun saveCalendar(value: String) {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, secret())
        val encrypted = cipher.doFinal(value.toByteArray(Charsets.UTF_8))
        check(prefs.edit().putString("calendar_ciphertext", Base64.encodeToString(encrypted, Base64.NO_WRAP))
            .putString("calendar_iv", Base64.encodeToString(cipher.iv, Base64.NO_WRAP)).commit())
    }
    fun readCalendar(): String? {
        val data = prefs.getString("calendar_ciphertext", null) ?: return null
        val iv = Base64.decode(prefs.getString("calendar_iv", "") ?: "", Base64.NO_WRAP)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, secret(), GCMParameterSpec(128, iv))
        return cipher.doFinal(Base64.decode(data, Base64.NO_WRAP)).toString(Charsets.UTF_8)
    }
    fun clearCalendar() {
        prefs.edit().remove("calendar_ciphertext").remove("calendar_iv").commit()
    }
    private fun cache(provider: String) = AtomicFile(File(context.filesDir, "sync_${provider}.json"))
    @Synchronized fun read(provider: String): JSONObject = try {
        JSONObject(cache(provider).readFully().toString(Charsets.UTF_8))
    } catch (_: Exception) { JSONObject() }
    @Synchronized fun write(provider: String, data: JSONObject) {
        val file = cache(provider); val out = file.startWrite()
        try { out.write(data.toString().toByteArray(Charsets.UTF_8)); file.finishWrite(out) }
        catch (e: Exception) { file.failWrite(out); throw e }
    }
    fun status(provider: String, message: String, success: Boolean) {
        val edit = prefs.edit().putString("${provider}_message", message)
        if (success) edit.putString("${provider}_last", java.time.Instant.now().toString())
        edit.apply()
    }
    // Small, non-secret revision token. Avoid reading/parsing cached provider payloads on unchanged polls.
    fun snapshotRevision(): String = JSONObject()
        .put("garminConnected", garminEnabled).put("healthConnected", healthEnabled).put("auto", autoEnabled)
        .put("garminMessage", prefs.getString("garmin_message", ""))
        .put("healthMessage", prefs.getString("health_message", ""))
        .put("garminLast", prefs.getString("garmin_last", ""))
        .put("healthLast", prefs.getString("health_last", ""))
        .apply {
            for (provider in listOf("garmin", "health")) {
                val file = File(context.filesDir, "sync_${provider}.json")
                put(provider, "${file.lastModified()}:${file.length()}")
            }
        }.toString()
    fun snapshot(): JSONObject = JSONObject()
        .put("garminConnected", garminEnabled).put("healthConnected", healthEnabled).put("auto", autoEnabled)
        .put("garminMessage", prefs.getString("garmin_message", "Connect a personal Garmin API key"))
        .put("healthMessage", prefs.getString("health_message", "Connect Health Connect"))
        .put("garminLast", prefs.getString("garmin_last", "")).put("healthLast", prefs.getString("health_last", ""))
        .put("garmin", read("garmin")).put("health", read("health"))
}
