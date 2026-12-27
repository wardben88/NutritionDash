package com.averagedadtris.fitness

import android.content.Context
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.NutritionRecord
import androidx.health.connect.client.records.WeightRecord
import androidx.health.connect.client.records.BodyFatRecord
import androidx.health.connect.client.records.Record
import androidx.health.connect.client.records.metadata.DataOrigin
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
    val BODY_FAT = HealthPermission.getReadPermission(BodyFatRecord::class)
    val basePermissions = setOf(NUTRITION, WEIGHT, BODY_FAT)
    private const val MYNETDIARY = "com.fourtechnologies.mynetdiary.ad"
    private const val RENPHO = "com.renpho.health"
    private val zone = ZoneId.of("Australia/Brisbane")
    fun backgroundAvailable(c: HealthConnectClient) =
        c.features.getFeatureStatus(HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND) ==
            HealthConnectFeatures.FEATURE_STATUS_AVAILABLE
    fun available(context: Context) = HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE
    private suspend fun <T: Record> readAll(client: HealthConnectClient, type: KClass<T>, time: TimeRangeFilter, origins: Set<DataOrigin> = emptySet()): List<T> {
        val list = ArrayList<T>(); var page: String? = null
        do {
            val result = client.readRecords(ReadRecordsRequest(recordType=type, timeRangeFilter=time, dataOriginFilter=origins, pageSize=1000, pageToken=page))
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
            throw IllegalStateException("Allow background access in Health Connect for automatic Health Connect sync")
        if (grants.intersect(basePermissions).isEmpty()) throw IllegalStateException("No nutrition, weight or body fat read permission")
        val today = LocalDate.now(zone)
        val time = TimeRangeFilter.between(today.minusDays(27).atStartOfDay(zone).toInstant(), Instant.now())
        val nutrition = JSONArray()
        val weights = JSONArray()
        val renphoWeights = JSONArray()
        val renphoBodyFat = JSONArray()
        val warnings = mutableListOf<String>()
        if (NUTRITION in grants) {
            // Select only the free Android MyNetDiary app. Never sum the same food from other providers.
            val records = readAll(client, NutritionRecord::class, time, setOf(DataOrigin(MYNETDIARY)))
                .filter { it.metadata.dataOrigin.packageName == MYNETDIARY }
                .distinctBy { it.metadata.id }
            if (records.isEmpty()) warnings.add("No MyNetDiary food records found; enable Nutrition write access in MyNetDiary.")
            for ((date, rows) in records.groupBy { it.startTime.atZone(zone).toLocalDate().toString() }.toSortedMap()) {
                val row = JSONObject().put("date",date).put("source","MyNetDiary · Health Connect").put("complete",false)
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
                total("potassium",rows.map { it.potassium?.inGrams?.times(1000) })
                total("magnesium",rows.map { it.magnesium?.inGrams?.times(1000) })
                total("calcium",rows.map { it.calcium?.inGrams?.times(1000) })
                total("iron",rows.map { it.iron?.inGrams?.times(1000) })
                total("caffeine",rows.map { it.caffeine?.inGrams?.times(1000) })
                total("vitaminC",rows.map { it.vitaminC?.inGrams?.times(1000) })
                total("b12",rows.map { it.vitaminB12?.inGrams?.times(1_000_000) })
                total("folate",rows.map { it.folate?.inGrams?.times(1_000_000) })
                total("vitaminD",rows.map { it.vitaminD?.inGrams?.times(40_000_000) })
                total("zinc",rows.map { it.zinc?.inGrams?.times(1000) })
                total("saturatedFat",rows.map { it.saturatedFat?.inGrams })
                nutrition.put(row)
            }
        } else warnings.add("Nutrition permission not granted")
        if (WEIGHT in grants) {
            val records=readAll(client, WeightRecord::class, time).filter { it.weight.inKilograms.isFinite() && it.weight.inKilograms>0 }
            val (renpho, other) = records.partition { it.metadata.dataOrigin.packageName == RENPHO }
            // Dedicated RENPHO history: one latest reading per local date. Never turn smart-scale estimates into Tanita scans.
            for ((date, rows) in renpho.groupBy { it.time.atZone(zone).toLocalDate().toString() }.toSortedMap()) {
                val r = rows.maxByOrNull { it.time } ?: continue
                renphoWeights.put(JSONObject().put("date", date).put("kg", r.weight.inKilograms)
                    .put("at", r.time.toString()).put("source", "RENPHO · Health Connect"))
            }
            // Keep existing generic Health Connect weight sync, but never include RENPHO in that list too.
            for ((date, rows) in other.groupBy { it.time.atZone(zone).toLocalDate().toString() }.toSortedMap()) {
                val r = rows.maxByOrNull { it.time } ?: continue
                weights.put(JSONObject().put("date",date).put("kg",r.weight.inKilograms).put("source","Health Connect"))
            }
            if (renpho.isEmpty()) warnings.add("No RENPHO weight records found; open RENPHO and sync a weigh-in.")
        } else warnings.add("Weight permission not granted")
        if (BODY_FAT in grants) {
            val records = readAll(client, BodyFatRecord::class, time)
                .filter { it.metadata.dataOrigin.packageName == RENPHO && it.percentage.value.isFinite() && it.percentage.value > 0 && it.percentage.value < 100 }
            for ((date, rows) in records.groupBy { it.time.atZone(zone).toLocalDate().toString() }.toSortedMap()) {
                val r = rows.maxByOrNull { it.time } ?: continue
                renphoBodyFat.put(JSONObject().put("date", date).put("fat", r.percentage.value)
                    .put("at", r.time.toString()).put("source", "RENPHO · Health Connect"))
            }
            if (records.isEmpty()) warnings.add("No RENPHO body fat records found; check RENPHO sharing and take a measurement.")
        } else warnings.add("Body fat permission not granted; select Manage permissions")
        return JSONObject().put("nutrition",nutrition).put("nutritionProvider",MYNETDIARY).put("weights",weights).put("renphoWeights",renphoWeights).put("renphoBodyFat",renphoBodyFat).put("warnings",JSONArray(warnings)).put("fetchedAt",Instant.now().toString())
    }
}
