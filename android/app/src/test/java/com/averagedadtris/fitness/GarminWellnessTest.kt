package com.averagedadtris.fitness

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class GarminWellnessTest {
    @Test fun rangeDataAndNestedFields() {
        val rows=GarminWellness.rows("""{"data":[{"calendarDate":"2026-12-30","heartRate":{"restingValue":48,"minValue":39},"movement":{"steps":{"value":349}},"stress":{"avgLevel":21},"bodyBattery":{"maxValue":80,"chargedValue":62}}]}""")
        assertEquals(1,rows.size)
        val r=GarminWellness.summary(rows.single())
        assertEquals(48,r.getInt("restingHr"))
        assertEquals(349,r.getInt("steps"))
        assertEquals(21,r.getInt("stress"))
        assertFalse(r.has("battery"))
        assertFalse(r.has("readiness"))
    }
    @Test fun flatAndMissingValues() {
        val r=GarminWellness.summary(JSONObject("""{"calendarDate":"2026-12-30","restingHeartRate":48,"bodyBatteryMostRecentValue":0,"recoveryTimeInMinutes":90}"""))
        assertEquals(48,r.getInt("restingHr"))
        assertEquals(0,r.getInt("battery"))
        assertEquals(1.5,r.getDouble("recovery"),0.001)
        val missing=GarminWellness.summary(JSONObject("""{"calendarDate":"2026-12-30","heartRate":{"restingValue":0,"minValue":42},"stress":{"avgLevel":-1}}"""))
        assertFalse(missing.has("restingHr"))
        assertFalse(missing.has("stress"))
        assertTrue(GarminWellness.rows("""{"data":[]}""").isEmpty())
        assertTrue(GarminWellness.rows("null").isEmpty())
    }
    @Test fun batteryChoosesMostRecentValidTimestampNotMax() {
        val report=JSONObject("""{"bodyBatteryValueDescriptorDTOList":[{"key":"BODY_BATTERY_LEVEL","index":1},{"key":"TIMESTAMP","index":0}],"bodyBatteryValuesArray":[[2000,45],[3000,-1],[1000,82],[4000,null]]}""")
        assertEquals(45.0,GarminWellness.battery(report)!!,0.0)
        assertNull(GarminWellness.battery(JSONObject("""{"charged":52,"drained":20,"bodyBatteryValuesArray":[[1000,88]]}""")))
    }
    @Test fun stressAndResponseFormat() {
        assertEquals(21.0,GarminWellness.stress(JSONObject("""{"values":{"overallStressLevel":21}}"""))!!,0.0)
        assertNull(GarminWellness.stress(JSONObject("""{"values":{"overallStressLevel":-1}}""")))
        assertThrows(IllegalArgumentException::class.java) { GarminWellness.rows("""{"data":{}}""") }
    }
}
