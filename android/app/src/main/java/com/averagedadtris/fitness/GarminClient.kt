package com.averagedadtris.fitness

import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.time.LocalDate
import java.time.ZoneId

internal class GarminClient(private val key: String) {
    private val base = "https://personal.connectapi.garmin.com"
    private var token = ""
    private fun request(path: String, auth: String, post: Boolean = false): String {
        val connection = URL(base + path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = if (post) "POST" else "GET"
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 18000
            connection.readTimeout = 25000
            connection.setRequestProperty("Authorization", auth)
            connection.setRequestProperty("Accept", "*/*")
            val status = connection.responseCode
            if (status == 204) return ""
            if (status !in 200..299) throw RequestError(status)
            return connection.inputStream.bufferedReader().use { it.readText() }
        } finally { connection.disconnect() }
    }
    class RequestError(val code: Int) : Exception("Garmin HTTP $code") {
        fun display() = when (code) {
            401,403 -> "Garmin key expired, was revoked, or is not authorised. Reconnect in Sync settings."
            429 -> "Garmin rate limit reached; retry at the next sync."
            else -> "Garmin returned HTTP $code; existing imports kept."
        }
    }
    private fun get(path: String) = request(path, "Bearer $token")
    private fun getArray(path: String): JSONArray = get(path).let { if(it.isBlank() || it == "null") JSONArray() else JSONArray(it) }
    private fun number(o: JSONObject, vararg keys: String): Double? = keys.firstNotNullOfOrNull { k ->
        if (o.isNull(k)) null else o.optDouble(k).takeIf { it.isFinite() && it >= 0 }
    }
    private fun date(o: JSONObject): String? = listOf("calendarDate","summaryDate","date","startTimeLocal","localDate").firstNotNullOfOrNull {
        o.optString(it).take(10).takeIf { d -> runCatching { LocalDate.parse(d) }.isSuccess }
    }
    private fun add(o: JSONObject, k: String, v: Double?, lo: Double=0.0, hi: Double=Double.MAX_VALUE) {
        if (v != null && v in lo..hi) o.put(k, v)
    }
    private fun sport(value: String): String {
        val t = value.lowercase()
        return when {
            "swim" in t -> "Swim"
            "cycling" in t || "biking" in t || "bike" in t || "bmx" in t -> "Bike"
            "running" in t || "run" in t -> "Run"
            "walking" in t || "hiking" in t -> "Walk"
            "strength" in t || "weight" in t -> "Strength"
            else -> "Other"
        }
    }
    fun pull(): JSONObject {
        val raw = request("/personalapitoken-service/personal-api/personal-api-key/token", "ApiKey $key", true).trim()
        token = if (raw.startsWith("{")) JSONObject(raw).optString("access_token").ifBlank { JSONObject(raw).optString("accessToken") }.ifBlank { JSONObject(raw).optString("token") } else raw.trim('"')
        require(token.isNotBlank()) { "Garmin did not return a token" }
        val end = LocalDate.now(ZoneId.of("Australia/Brisbane"))
        val start = end.minusDays(89)
        val acts = JSONArray()
        val seen = mutableSetOf<String>()
        for (offset in 0..1900 step 100) {
            val page = getArray("/activitylist-service/activities/search/activities?start=$offset&limit=100&startDate=$start&endDate=$end&excludeChildren=false")
            for (i in 0 until page.length()) {
                val a = page.optJSONObject(i) ?: continue
                if (a.optBoolean("isParent") || a.optBoolean("isMultiSportParent")) continue
                val id = a.optString("activityId")
                val day = date(a) ?: continue
                val type = a.optJSONObject("activityType")?.optString("typeKey") ?: a.optString("activityType")
                val secs = number(a, "duration","durationInSeconds") ?: continue
                if (id.isBlank() || type.isBlank() || secs <= 0 || secs > 604800 || !seen.add(id)) continue
                val row = JSONObject().put("key","id:$id").put("date",day).put("activityType",type.take(120))
                    .put("type",sport(type)).put("title",a.optString("activityName",type).take(300))
                    .put("hours",secs/3600).put("source","Garmin")
                fun nullable(k: String, v: Double?) { row.put(k, v ?: JSONObject.NULL) }
                nullable("distance",number(a,"distance","distanceInMeters"))
                nullable("hr",number(a,"averageHR","avgHr","averageHr"))
                nullable("maxHr",number(a,"maxHR","maxHr"))
                nullable("power",number(a,"avgPower","averagePower"))
                acts.put(row)
            }
            if (page.length() < 100) break
            if (offset == 1900) throw IllegalStateException("Activity history page limit; try a smaller range")
        }
        val dStart = end.minusDays(27)
        val days = sortedMapOf<String,JSONObject>()
        val warnings = mutableListOf<String>()
        fun row(d: String) = days.getOrPut(d) { JSONObject().put("date",d) }
        fun optional(name: String, block: () -> Unit) {
            try { block() } catch (e: Exception) { warnings.add(if(e is RequestError) "$name (HTTP ${e.code})" else "$name (unavailable)") }
        }
        optional("daily wellness") {
            // Daily summary field aliases vary by device and account.
            val body = get("/usersummary-service/v2/dailysummaries?startDate=$dStart&endDate=$end").trim()
            val a = if(body.startsWith("[")) JSONArray(body) else if(body.startsWith("{")) {
                val obj=JSONObject(body)
                obj.optJSONArray("dailySummaries") ?: obj.optJSONArray("summaries") ?: JSONArray().put(obj)
            } else JSONArray()
            for (i in 0 until a.length()) {
                val o = a.optJSONObject(i) ?: continue
                val r = row(date(o) ?: continue)
                add(r,"steps",number(o,"totalSteps","steps"),0.0,200000.0)
                add(r,"restingHr",number(o,"restingHeartRate","restingHr","restingHeartRateInBeatsPerMinute"),1.0,250.0)
                add(r,"stress",number(o,"averageStressLevel","avgStressLevel"),0.0,100.0)
                add(r,"battery",number(o,"bodyBatteryMostRecentValue","bodyBatteryEnd","bodyBattery","bodyBatteryValue"),0.0,100.0)
                add(r,"readiness",number(o,"trainingReadinessScore"),0.0,100.0)
                add(r,"load",number(o,"acuteTrainingLoad","acuteLoad"),0.0,100000.0)
                add(r,"recovery",number(o,"recoveryTimeHours","recoveryHours"),0.0,336.0)
            }
        }
        optional("sleep") {
            val a = getArray("/sleep-service/sleep/dailySleepSummariesByDate?startDate=$dStart&endDate=$end")
            for (i in 0 until a.length()) {
                val o = a.optJSONObject(i) ?: continue
                val r = row(date(o) ?: continue)
                add(r,"sleepHours",number(o,"sleepTimeSeconds")?.div(3600),0.0,24.0)
                val score = o.optJSONObject("sleepScores")?.optJSONObject("overall")
                add(r,"sleepScore",number(o,"sleepScore") ?: score?.let {number(it,"value","score")},0.0,100.0)
            }
        }
        optional("HRV") {
            val body = get("/hrv-service/hrv/daily/$dStart/$end")
            val a = if (body.startsWith("[")) JSONArray(body) else if (body.startsWith("{")) JSONObject(body).optJSONArray("hrvSummaries") ?: JSONArray() else JSONArray()
            for (i in 0 until a.length()) {
                val o = a.optJSONObject(i) ?: continue
                add(row(date(o) ?: continue),"hrv",number(o,"lastNightAvg","overnightHrv","averageHrv"),1.0,400.0)
            }
        }
        optional("VO2 max") {
            val a = getArray("/metrics-service/metrics/maxmet/daily/$dStart/$end")
            for (i in 0 until a.length()) {
                val o = a.optJSONObject(i) ?: continue
                for ((field,metric) in listOf("generic" to "runVo2","cycling" to "bikeVo2")) {
                    val v = o.optJSONObject(field) ?: continue
                    add(row(date(v) ?: continue),metric,number(v,"vo2MaxPreciseValue","vo2MaxValue"),1.0,120.0)
                }
            }
        }
        val metrics = listOf("restingHr","battery","sleepHours","hrv","readiness","load","recovery")
        val missing = metrics.filter { name -> days.values.none { it.has(name) } }
        if(missing.isNotEmpty()) warnings.add("No values returned: " + missing.joinToString(", "))
        return JSONObject().put("activities",acts).put("days",JSONArray(days.values.filter { it.length()>1 }))
            .put("fetchedAt",java.time.Instant.now().toString()).put("warnings",JSONArray(warnings))
    }
}
