package com.averagedadtris.fitness

import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate

/** Only named, directly reported measurements are imported. Never guess RHR from minimum HR
 * or Body Battery from daily high/low, charged/drained totals, or a chart's unlabeled columns. */
internal object GarminWellness {
    fun date(o: JSONObject): String? = listOf("calendarDate","summaryDate","date","startTimeLocal","localDate").firstNotNullOfOrNull {
        o.optString(it).take(10).takeIf { d -> runCatching { LocalDate.parse(d) }.isSuccess }
    }
    fun number(o: JSONObject?, vararg keys: String): Double? = keys.firstNotNullOfOrNull { k ->
        if (o == null || o.isNull(k)) null else o.optDouble(k).takeIf { it.isFinite() && it >= 0 }
    }
    fun rows(body: String, vararg wrappers: String): List<JSONObject> {
        val raw = body.trim()
        if (raw.isEmpty() || raw == "null") return emptyList()
        val array = if (raw.startsWith("[")) JSONArray(raw) else {
            val obj = JSONObject(raw)
            val wrapper = (listOf("data") + wrappers).firstOrNull { obj.has(it) }
            if (wrapper == null) JSONArray().put(obj)
            else if (obj.isNull(wrapper)) JSONArray()
            else obj.optJSONArray(wrapper) ?: throw IllegalArgumentException("Unexpected Garmin collection format")
        }
        return (0 until array.length()).map { array.optJSONObject(it) ?: throw IllegalArgumentException("Unexpected Garmin row") }
    }
    private fun put(o: JSONObject, k: String, v: Double?, lo: Double, hi: Double) {
        if(v != null && v in lo..hi) o.put(k,v)
    }
    fun summary(o: JSONObject): JSONObject {
        val r = JSONObject()
        date(o)?.let { r.put("date",it) }
        put(r,"steps",number(o,"totalSteps","steps") ?: number(o.optJSONObject("movement")?.optJSONObject("steps"),"value"),0.0,200000.0)
        put(r,"restingHr",number(o,"restingHeartRate","restingHr","restingHeartRateInBeatsPerMinute") ?: number(o.optJSONObject("heartRate"),"restingValue","restingHeartRate"),1.0,250.0)
        put(r,"stress",number(o,"averageStressLevel","avgStressLevel") ?: number(o.optJSONObject("stress"),"avgLevel","averageStressLevel"),0.0,100.0)
        put(r,"battery",number(o,"bodyBatteryMostRecentValue","bodyBatteryEnd","bodyBatteryValue","bodyBatteryEndOfDay") ?: number(o.optJSONObject("bodyBattery"),"mostRecentValue","endValue"),0.0,100.0)
        // Retain explicitly named legacy fields if a future/older API exposes them.
        put(r,"readiness",number(o,"trainingReadinessScore"),0.0,100.0)
        put(r,"load",number(o,"acuteTrainingLoad","acuteLoad"),0.0,100000.0)
        put(r,"recovery",number(o,"recoveryTimeHours","recoveryHours","recoveryTimeInHours") ?: number(o,"recoveryTimeInMinutes")?.div(60) ?: number(o,"recoveryTimeInSeconds")?.div(3600),0.0,336.0)
        return r
    }
    fun stress(o: JSONObject): Double? = number(o.optJSONObject("values"),"overallStressLevel")?.takeIf { it <= 100 }
    fun battery(o: JSONObject): Double? {
        val direct = number(o,"bodyBatteryMostRecentValue","bodyBatteryEnd","bodyBatteryEndOfDay","bodyBatteryValue")
        if (direct != null && direct <= 100) return direct
        val descriptors = o.optJSONArray("bodyBatteryValueDescriptorDTOList") ?: return null
        val values = o.optJSONArray("bodyBatteryValuesArray") ?: return null
        fun index(vararg keys: String): Int? {
            for(i in 0 until descriptors.length()) {
                val d = descriptors.optJSONObject(i) ?: continue
                val key = d.optString("key").lowercase().replace(Regex("[^a-z0-9]"),"")
                if (key in keys && !d.isNull("index")) return d.optInt("index",-1).takeIf { it >= 0 }
            }
            return null
        }
        val level = index("bodybattery","bodybatterylevel","bodybatteryvalue","level") ?: return null
        val stamp = index("timestamp","timestampgmt","time","epoch","epochmillis","epochmilliseconds") ?: return null
        if (level == stamp) return null
        var latest = -1.0
        var result: Double? = null
        for(i in 0 until values.length()) {
            val entry = values.optJSONArray(i) ?: continue
            val time = entry.optDouble(stamp)
            val value = entry.optDouble(level)
            if (time.isFinite() && time >= latest && value in 0.0..100.0) {
                latest = time
                result = value
            }
        }
        return result
    }
}
