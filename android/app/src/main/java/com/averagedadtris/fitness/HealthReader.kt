package com.averagedadtris.fitness

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import kotlin.reflect.KClass

internal object HealthReader {
    const val BACKGROUND = "android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND"
    val NUTRITION = HealthPermission.getReadPermission(NutritionRecord::class)
    val WEIGHT = HealthPermission.getReadPermission(WeightRecord::class)
    val basePermissions = setOf(NUTRITION, WEIGHT)
    private val zone = ZoneId.of("Australia/Brisbane")
    fun backgroundAvailable(c: HealthConnectClient) =
        c.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
    fun available(context: Context) = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
    private suspend fun <T: Record> readAll(client: HealthConnectClient, type: KClass<T>, time: TimeRangeFilter): List<T> {
        val list = ArrayList<T>(); var page: String? = null
        do {
            val result = client.readRecords(ReadRecordsRequest(recordType=type, timeRangeFilter=time, pageSize=1000, pageToken=page))
            list.addAll(result.records); page = result.pageToken
            require(list.size < 100000) { "Health Connect record limit reached" }
        } while (page != null)
        return list
    }
    suspend fun pull(context: Context, background: Boolean): JSONObject {
        if (!available(context)) throw IllegalStateException("Health Connect is unavailable on this device")
        val client = HealthConnectClient.getOrCreate(context)
        val grants = client.permissionController.getGrantedPermissions()
        if (background && (!backgroundAvailable(client) || BACKGROUND !in grants))
            throw IllegalStateException("Allow background access in Health Connect for automatic nutrition sync")
        if (grants.intersect(basePermissions).isEmpty()) throw IllegalStateException("No nutrition or weight read permission")
        val today = LocalDate.now(zone)
        val time = TimeRangeFilter.between(today.minusDays(27).atStartOfDay(zone).toInstant(), Instant.now())
        val nutrition = JSONArray()
        val weights = JSONArray()
        val warnings = mutableListOf<String>()
        if (NUTRITION in grants) {
            val all = readAll(client, NutritionRecord::class, time)
            // Select Cronometer only, never sum duplicate foods from other apps.
            val cron = all.filter { it.metadata.dataOrigin.packageName.startsWith("com.cronometer.") || it.metadata.dataOrigin.packageName=="com.cronometer" }
                .distinctBy { it.metadata.id }
            if (cron.isEmpty()) warnings.add("No Cronometer food records found; enable Food sharing in Cronometer.")
            for ((date, rows) in cron.groupBy { it.startTime.atZone(zone).toLocalDate().toString() }.toSortedMap()) {
                val row = JSONObject().put("date",date).put("source","Cronometer · Health Connect").put("complete",false)
                fun total(key:String, values:List<Double?>) {
                    val n=values.filterNotNull().filter { it.isFinite() && it>=0 }
                    row.put(key, if(n.isEmpty()) JSONObject.NULL else n.sum())
                }
                total("kcal",rows.map { it.energy?.inKilocalories })
                total("protein",rows.map { it.protein?.inGrams })
                total("carbs",rows.map { it.totalCarbohydrate?.inGrams })
                total("fat",rows.map { it.totalFat?.inGrams })
                total("fiber",rows.map { it.dietaryFiber?.inGrams })
                total("sodium",rows.map { it.sodium?.inGrams?.times(1000) })
                nutrition.put(row)
            }
        } else warnings.add("Nutrition permission not granted")
        if (WEIGHT in grants) {
            val records=readAll(client, WeightRecord::class, time).filter { it.weight.inKilograms.isFinite() && it.weight.inKilograms>0 }
            for ((date, rows) in records.groupBy { it.time.atZone(zone).toLocalDate().toString() }.toSortedMap()) {
                val r=rows.maxByOrNull { it.time } ?: continue
                weights.put(JSONObject().put("date",date).put("kg",r.weight.inKilograms).put("source","Health Connect"))
            }
        } else warnings.add("Weight permission not granted")
        return JSONObject().put("nutrition",nutrition).put("weights",weights).put("warnings",JSONArray(warnings)).put("fetchedAt",Instant.now().toString())
    }
}
