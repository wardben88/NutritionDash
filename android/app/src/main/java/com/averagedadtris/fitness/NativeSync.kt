package com.averagedadtris.fitness

import android.content.Context
import androidx.work.*
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.concurrent.TimeUnit

internal object NativeSync {
    private val mutex = Mutex()
    const val WORK = "fitness-dashboard-periodic-sync"
    fun schedule(context: Context) {
        val store = SyncStore(context)
        val wm = WorkManager.getInstance(context)
        if (!store.autoEnabled || (!store.garminEnabled && !store.healthEnabled)) {
            wm.cancelUniqueWork(WORK); return
        }
        val constraints = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()
        val job = PeriodicWorkRequestBuilder<SyncWorker>(4,TimeUnit.HOURS)
            .setConstraints(constraints).setInitialDelay(4,TimeUnit.HOURS).build()
        wm.enqueueUniquePeriodicWork(WORK,ExistingPeriodicWorkPolicy.KEEP,job)
    }
    suspend fun sync(context: Context, background: Boolean) = mutex.withLock {
        withContext(Dispatchers.IO) {
            val store=SyncStore(context)
            var failed=false
            if (store.garminEnabled) {
                try {
                    val key=store.readKey() ?: error("No key")
                    val data=GarminClient(key).pull()
                    if (store.garminEnabled && store.readKey()==key) {
                        store.write("garmin",data)
                        val warnings=data.optJSONArray("warnings")
                        val n=data.optJSONArray("activities")?.length() ?: 0
                        val days=data.optJSONArray("days")?.length() ?: 0
                        store.status("garmin","$n activities · $days wellness days" + if((warnings?.length() ?: 0)>0) " · " + (0 until (warnings?.length() ?: 0)).joinToString("; ") { warnings?.optString(it).orEmpty() } else "",true)
                    }
                } catch(e: CancellationException) { throw e }
                catch(e: GarminClient.RequestError) { failed=true; store.status("garmin",e.display(),false) }
                catch(e: Exception) { failed=true; store.status("garmin","Garmin sync unsuccessful (network or data format). Existing imports kept.",false) }
            }
            if(store.healthEnabled) {
                try {
                    val data=HealthReader.pull(context,background)
                    if(store.healthEnabled) {
                        store.write("health",data)
                        val n=data.optJSONArray("nutrition")?.length() ?: 0
                        val w=data.optJSONArray("weights")?.length() ?: 0
                        val rw=data.optJSONArray("renphoWeights")?.length() ?: 0
                        val rf=data.optJSONArray("renphoBodyFat")?.length() ?: 0
                        val warnings=data.optJSONArray("warnings")
                        val warningText=(0 until (warnings?.length() ?: 0)).joinToString(" · ") { warnings?.optString(it).orEmpty() }
                        store.status("health","$n MyNetDiary food-log days · $rw RENPHO weights · $rf RENPHO body fat · $w other weights" + if(warningText.isNotEmpty()) " · $warningText" else "",true)
                    }
                } catch(e: CancellationException) { throw e }
                catch(e: Exception) { failed=true; store.status("health",if(e is IllegalStateException) (e.message ?: "Health Connect unavailable") else "Health Connect read failed. Check permissions. Existing imports kept.",false) }
            }
            !failed
        }
    }
}
class SyncWorker(context: Context, params: WorkerParameters): CoroutineWorker(context,params) {
    override suspend fun doWork(): Result {
        if(!SyncStore(applicationContext).autoEnabled) return Result.success()
        val ok=NativeSync.sync(applicationContext,true)
        return if(!ok && runAttemptCount<2) Result.retry() else Result.success()
    }
}
