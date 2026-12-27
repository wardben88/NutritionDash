package com.averagedadtris.fitness

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import java.time.LocalDate
import java.time.ZoneId

class CoachWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) manager.updateAppWidget(id, views(context))
    }
    companion object {
        private fun prefs(c: Context) = c.getSharedPreferences("coach_widget", Context.MODE_PRIVATE)
        private fun views(context: Context): RemoteViews {
            val p=prefs(context)
            val date=p.getString("date","").orEmpty()
            val current=date==LocalDate.now(ZoneId.of("Australia/Brisbane")).toString()
            return RemoteViews(context.packageName,R.layout.coach_widget).apply {
                setTextViewText(R.id.coach_widget_title,if(current) p.getString("session","Open dashboard") else "Open dashboard")
                setTextViewText(R.id.coach_widget_review,if(current) p.getString("review","Daily briefing") else "Refresh daily briefing")
                setTextViewText(R.id.coach_widget_date,if(date.isEmpty()) "No dashboard refresh yet" else "Updated $date")
                setOnClickPendingIntent(R.id.coach_widget_root,PendingIntent.getActivity(context,81,Intent(context,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            }
        }
        private fun update(c:Context) {
            val m=AppWidgetManager.getInstance(c)
            for(id in m.getAppWidgetIds(ComponentName(c,CoachWidget::class.java))) m.updateAppWidget(id,views(c))
        }
        fun save(c:Context,date:String,session:String,review:String) {
            if(!runCatching { LocalDate.parse(date) }.isSuccess) return
            val p=prefs(c)
            if(p.getString("date","")==date && p.getString("session","")==session && p.getString("review","")==review) return
            p.edit().putString("date",date).putString("session",session.take(110)).putString("review",review.take(90)).apply()
            update(c)
        }
        fun clear(c:Context){prefs(c).edit().clear().apply();update(c)}
    }
}
