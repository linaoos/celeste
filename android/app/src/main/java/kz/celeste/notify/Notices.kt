package kz.celeste.notify

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import kz.celeste.data.Crew
import kz.celeste.ui.MainActivity

object NoticeLimit {
    const val GAP_MS = 120_000L
    const val HOUR = 4
    const val DAY = 12
    fun allow(now: Long, stamps: List<Long>): Boolean {
        val recent = stamps.filter { now - it < 86_400_000L }
        if (recent.size >= DAY) return false
        if (recent.count { now - it < 3_600_000L } >= HOUR) return false
        val last = recent.maxOrNull() ?: return true
        return now - last >= GAP_MS
    }
}

object NoticeApp { @Volatile var context: android.content.Context? = null }

object Notices {
    const val CHANNEL = "ybot_colleagues"
    const val OPEN = "kz.celeste.NOTICE_OPEN"
    const val DISMISS = "kz.celeste.NOTICE_DISMISS"

    fun ensure(context: Context) {
        val nm = context.getSystemService(NotificationManager::class.java)
        nm.createNotificationChannel(
            NotificationChannel(CHANNEL, "Коллеги Ybot", NotificationManager.IMPORTANCE_DEFAULT).apply {
                description = "Предложения, результаты задач и напоминания"
            },
        )
    }

    fun post(context: Context, colleagueId: String, title: String, body: String): String {
        ensure(context)
        val mate = Crew.byId(colleagueId)
        if (!mate.notifications) return "muted"
        val prefs = context.getSharedPreferences("notices", Context.MODE_PRIVATE)
        val now = System.currentTimeMillis()
        val stamps = prefs.getString("stamps", "").orEmpty().split(',').mapNotNull { it.toLongOrNull() }
        if (!NoticeLimit.allow(now, stamps)) return "limited"
        val id = (now % Int.MAX_VALUE).toInt()
        val open = PendingIntent.getActivity(
            context, id,
            Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                .putExtra("colleague", colleagueId).setAction(OPEN),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val dismiss = PendingIntent.getBroadcast(
            context, id + 1,
            Intent(context, NoticeReceiver::class.java).setAction(DISMISS).putExtra("id", id),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val note = android.app.Notification.Builder(context, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_dialog_info)
            .setContentTitle(title.ifBlank { mate.name })
            .setContentText(body.take(140))
            .setStyle(android.app.Notification.BigTextStyle().bigText(body.take(500)))
            .setContentIntent(open)
            .setAutoCancel(true)
            .setVisibility(android.app.Notification.VISIBILITY_PRIVATE)
            .addAction(android.app.Notification.Action.Builder(null, "Открыть чат", open).build())
            .addAction(android.app.Notification.Action.Builder(null, "Отклонить", dismiss).build())
            .build()
        context.getSystemService(NotificationManager::class.java).notify(id, note)
        prefs.edit().putString("stamps", (stamps + now).takeLast(20).joinToString(",")).apply()
        return "sent"
    }
}

class NoticeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Notices.DISMISS) {
            context.getSystemService(NotificationManager::class.java).cancel(intent.getIntExtra("id", 0))
        }
    }
}
