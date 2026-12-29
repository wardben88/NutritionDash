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
        val outcomes = JSONObject()
        val sources = mutableMapOf<String,MutableSet<String>>()
        val attempts = mutableMapOf<String,MutableList<String>>()
        var rateLimited = false
        fun row(d: String) = days.getOrPut(d) { JSONObject().put("date",d) }
        fun inRange(d: String?, startDate: LocalDate = dStart): Boolean = d != null && d >= startDate.toString() && d <= end.toString()
        fun addMetric(d: String?, k: String, v: Double?, lo: Double, hi: Double, source: String, startDate: LocalDate = dStart) {
            if (!inRange(d,startDate) || v == null || v !in lo..hi) return
            row(d!!).put(k,v)
            sources.getOrPut(k) { mutableSetOf() }.add(source)
        }
        fun mergeSummary(o: JSONObject, source: String, requestedDate: String? = null) {
            val r = GarminWellness.summary(o)
            val d = date(r) ?: requestedDate
            if (!inRange(d) || (requestedDate != null && d != requestedDate)) return
            for (k in r.keys()) if(k != "date") {
                row(d!!).put(k,r.get(k))
                sources.getOrPut(k) { mutableSetOf() }.add(source)
            }
        }
        fun optional(name: String, keys: List<String>, block: () -> Unit): Boolean {
            if (rateLimited) {
                outcomes.put(name,"skipped (rate limit)")
                keys.forEach { attempts.getOrPut(it) { mutableListOf() }.add("rate limited") }
                return false
            }
            return try {
                block()
                outcomes.put(name,"received response")
                keys.forEach { attempts.getOrPut(it) { mutableListOf() }.add("response received") }
                true
            } catch (e: Exception) {
                val state = if(e is RequestError) "HTTP ${e.code}" else if(e is org.json.JSONException || e is IllegalArgumentException) "unrecognised response format" else "network or timeout"
                if(e is RequestError && e.code == 429) rateLimited = true
                outcomes.put(name,state)
                warnings.add("$name ($state)")
                keys.forEach { attempts.getOrPut(it) { mutableListOf() }.add(state) }
                false
            }
        }
        optional("Daily wellness", listOf("restingHr","battery","stress","steps")) {
            // Garmin V2 returns {"data":[{"calendarDate": ..., "heartRate":{"restingValue":...}, ...}]}.
            GarminWellness.rows(get("/usersummary-service/v2/dailysummaries?startDate=$dStart&endDate=$end"),"dailySummaries","summaries")
                .forEach { mergeSummary(it,"Daily wellness") }
        }
        optional("Sleep",listOf("sleepHours","sleepScore")) {
            GarminWellness.rows(get("/sleep-service/sleep/dailySleepSummariesByDate?startDate=$dStart&endDate=$end"),"sleepSummaries").forEach { o ->
                val d = date(o)
                addMetric(d,"sleepHours",number(o,"sleepTimeSeconds","sleepDurationInSeconds")?.div(3600),0.0,24.0,"Sleep")
                val score = o.optJSONObject("sleepScores")?.optJSONObject("overall")
                addMetric(d,"sleepScore",number(o,"sleepScore") ?: score?.let {number(it,"value","score")},0.0,100.0,"Sleep")
            }
        }
        optional("HRV",listOf("hrv")) {
            GarminWellness.rows(get("/hrv-service/hrv/daily/$dStart/$end"),"hrvSummaries").forEach { o ->
                addMetric(date(o),"hrv",number(o,"lastNightAvg","overnightHrv","averageHrv"),1.0,400.0,"HRV")
            }
        }
        optional("VO2 max",listOf("runVo2","bikeVo2")) {
            // Garmin updates VO2 max only on qualifying activities; retain up to 90 days of separate estimates.
            GarminWellness.rows(get("/metrics-service/metrics/maxmet/daily/$start/$end"),"maxMet").forEach { o ->
                for ((field,metric) in listOf("generic" to "runVo2","cycling" to "bikeVo2")) {
                    val v = o.optJSONObject(field) ?: continue
                    addMetric(date(v) ?: date(o),metric,number(v,"vo2MaxPreciseValue","vo2MaxValue"),1.0,120.0,"VO2 max",start)
                }
            }
        }
        optional("Body Battery report",listOf("battery")) {
            GarminWellness.rows(get("/wellness-service/wellness/bodyBattery/reports/daily?startDate=$dStart&endDate=$end")).forEach { o ->
                addMetric(date(o),"battery",GarminWellness.battery(o),0.0,100.0,"Body Battery report")
            }
        }
        optional("Stress report",listOf("stress")) {
            GarminWellness.rows(get("/usersummary-service/stats/stress/daily/$dStart/$end")).forEach { o ->
                addMetric(date(o),"stress",GarminWellness.stress(o),0.0,100.0,"Stress report")
            }
        }
        // Only use single-date calls for gaps, bounded per sync. An error stops that
        // endpoint rather than hammering it. Prior device records are merged, not erased.
        for (offset in 0L..9L) {
            val d = end.minusDays(offset).toString()
            if (days[d]?.has("restingHr") == true) continue
            if (!optional("Daily heart rate",listOf("restingHr")) {
                GarminWellness.rows(get("/wellness-service/wellness/dailyHeartRate?date=$d")).forEach { o ->
                    val returned = date(o) ?: d
                    if(returned == d) addMetric(d,"restingHr",number(o,"restingHeartRate"),1.0,250.0,"Daily heart rate")
                }
            }) break
        }
        for (offset in 0L..2L) {
            val d = end.minusDays(offset).toString()
            if (days[d]?.has("battery") == true && days[d]?.has("restingHr") == true) continue
            if (!optional("Single-day wellness",listOf("battery","restingHr","stress","steps")) {
                GarminWellness.rows(get("/usersummary-service/usersummary/daily?calendarDate=$d")).forEach { mergeSummary(it,"Single-day wellness",d) }
            }) break
        }
        val metrics = listOf("restingHr","battery","sleepHours","hrv","readiness","load","recovery","runVo2","bikeVo2","stress","steps","sleepScore")
        val notDocumented = setOf("readiness","load","recovery")
        val diagnostics = JSONObject()
        for (k in metrics) {
            val count = days.values.count { it.has(k) }
            val tried = attempts[k].orEmpty()
            val status = when {
                count > 0 -> "received"
                k in notDocumented -> "not exposed"
                tried.any { it != "response received" } -> "request issue"
                else -> "not returned"
            }
            diagnostics.put(k,JSONObject().put("status",status).put("days",count)
                .put("sources",JSONArray(sources[k]?.toList() ?: emptyList<String>()))
                .put("attempts",JSONArray(tried.distinct())))
        }
        val missing = metrics.filter { diagnostics.getJSONObject(it).optString("status") == "not returned" }
        if(missing.isNotEmpty()) warnings.add("No values returned: " + missing.joinToString(", "))
        return JSONObject().put("activities",acts).put("days",JSONArray(days.values.filter { it.length()>1 }))
            .put("fetchedAt",java.time.Instant.now().toString()).put("warnings",JSONArray(warnings))
            .put("diagnostics",diagnostics).put("endpointStatus",outcomes)
    }
}
