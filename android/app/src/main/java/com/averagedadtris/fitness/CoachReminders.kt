package com.averagedadtris.fitness

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import androidx.work.*
import java.time.DayOfWeek
import java.time.Duration
import java.time.ZonedDateTime
import java.time.ZoneId
import java.util.concurrent.TimeUnit

internal object CoachReminders {
    const val WORK="fitness-coach-morning"
    const val CHANNEL="coach_reminders"
    fun schedule(c: Context,enabled:Boolean) {
        val p=c.getSharedPreferences("coach_reminders",Context.MODE_PRIVATE)
        val was=p.getBoolean("enabled",false)
        if(was==enabled) return
        p.edit().putBoolean("enabled",enabled).apply()
        val wm=WorkManager.getInstance(c)
        if(!enabled){wm.cancelUniqueWork(WORK);(c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager).cancel(80);return}
        val now=ZonedDateTime.now(ZoneId.of("Australia/Brisbane"))
        var next=now.withHour(7).withMinute(0).withSecond(0).withNano(0)
        if(!next.isAfter(now)) next=next.plusDays(1)
        val job=PeriodicWorkRequestBuilder<CoachReminderWorker>(24,TimeUnit.HOURS)
            .setInitialDelay(Duration.between(now,next).toMillis(),TimeUnit.MILLISECONDS).build()
        wm.enqueueUniquePeriodicWork(WORK,ExistingPeriodicWorkPolicy.UPDATE,job)
    }
}
class CoachReminderWorker(context: Context,params: WorkerParameters): Worker(context,params) {
    override fun doWork(): Result {
        val c=applicationContext
        if(!c.getSharedPreferences("coach_reminders",Context.MODE_PRIVATE).getBoolean("enabled",false) ||
            c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return Result.success()
        val m=c.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        m.createNotificationChannel(NotificationChannel(CoachReminders.CHANNEL,"Coach reminders",NotificationManager.IMPORTANCE_DEFAULT))
        val monday=ZonedDateTime.now(ZoneId.of("Australia/Brisbane")).dayOfWeek==DayOfWeek.MONDAY
        val text=if(monday) "Review your daily briefing and last week’s coaching report." else "Review your plan and complete your morning check-in."
        val intent=PendingIntent.getActivity(c,80,Intent(c,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        m.notify(80,Notification.Builder(c,CoachReminders.CHANNEL).setSmallIcon(R.drawable.app_icon).setContentTitle("Fitness Dashboard").setContentText(text).setContentIntent(intent).setAutoCancel(true).setVisibility(Notification.VISIBILITY_PRIVATE).build())
        return Result.success()
    }
}
