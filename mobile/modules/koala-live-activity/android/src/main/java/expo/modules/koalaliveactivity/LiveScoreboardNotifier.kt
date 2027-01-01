package expo.modules.koalaliveactivity

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

object LiveScoreboardNotifier {
  private const val CHANNEL_LIVE = "live_game"
  private const val CHANNEL_QUIET = "quiet"
  private const val NOTIFICATION_ID = 90420
  private const val TAG = "koala_live_game"

  private fun ensureChannels(context: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (manager.getNotificationChannel(CHANNEL_LIVE) == null) {
      val channel = NotificationChannel(
        CHANNEL_LIVE,
        "Live game scoreboard",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Ongoing lock-screen scoreboard for your live Koala games."
        setShowBadge(false)
        enableVibration(false)
        setSound(null, null)
        lockscreenVisibility = android.app.Notification.VISIBILITY_PUBLIC
      }
      manager.createNotificationChannel(channel)
    }
    if (manager.getNotificationChannel(CHANNEL_QUIET) == null) {
      val quiet = NotificationChannel(
        CHANNEL_QUIET,
        "Quiet notifications",
        NotificationManager.IMPORTANCE_LOW
      ).apply {
        description = "Notifications delivered during quiet hours."
        setShowBadge(false)
        enableVibration(false)
        setSound(null, null)
      }
      manager.createNotificationChannel(quiet)
    }
  }

  private fun stringOf(snapshot: Map<String, Any?>, key: String, fallback: String = ""): String {
    return (snapshot[key] as? String) ?: fallback
  }

  private fun intOf(snapshot: Map<String, Any?>, key: String, fallback: Int = 0): Int {
    return when (val value = snapshot[key]) {
      is Int -> value
      is Number -> value.toInt()
      is String -> value.toIntOrNull() ?: fallback
      else -> fallback
    }
  }

  private fun doubleOf(snapshot: Map<String, Any?>, key: String): Double? {
    return when (val value = snapshot[key]) {
      is Double -> value
      is Number -> value.toDouble()
      is String -> value.toDoubleOrNull()
      else -> null
    }
  }

  private fun clockText(seconds: Int): String {
    val s = kotlin.math.abs(seconds)
    return String.format("%d:%02d", s / 60, s % 60)
  }

  fun startOrUpdate(context: Context, snapshot: Map<String, Any?>) {
    ensureChannels(context)
    val gameId = stringOf(snapshot, "gameId")
    if (gameId.isEmpty()) return
    val status = stringOf(snapshot, "status", "live")
    val turn = intOf(snapshot, "turn")
    val p1Name = stringOf(snapshot, "p1Name", "Player 1")
    val p2Name = stringOf(snapshot, "p2Name", "Player 2")
    val p1Score = intOf(snapshot, "p1Score")
    val p2Score = intOf(snapshot, "p2Score")
    val p1Clock = intOf(snapshot, "p1Clock")
    val p2Clock = intOf(snapshot, "p2Clock")
    val turnEndsAt = doubleOf(snapshot, "turnEndsAt")
    val lastWord = stringOf(snapshot, "lastWord")
    val lastWordPoints = intOf(snapshot, "lastWordPoints")
    val winner = snapshot["winner"] as? String
    val endReason = stringOf(snapshot, "endReason")

    val views = android.widget.RemoteViews(context.packageName, R.layout.koala_live_game_notification)
    views.setTextViewText(R.id.koala_live_name1, p1Name)
    views.setTextViewText(R.id.koala_live_name2, p2Name)
    views.setTextViewText(R.id.koala_live_score1, p1Score.toString())
    views.setTextViewText(R.id.koala_live_score2, p2Score.toString())

    val live = status == "live"
    if (live && turn == 0 && turnEndsAt != null) {
      views.setChronometer(R.id.koala_live_clock1, turnEndsAt.toLong(), null, true)
      views.setChronometerCountDown(R.id.koala_live_clock1, true)
      views.setViewVisibility(R.id.koala_live_clock1, android.view.View.VISIBLE)
      views.setViewVisibility(R.id.koala_live_clock1_text, android.view.View.GONE)
    } else {
      views.setViewVisibility(R.id.koala_live_clock1, android.view.View.GONE)
      views.setViewVisibility(R.id.koala_live_clock1_text, android.view.View.VISIBLE)
      views.setTextViewText(R.id.koala_live_clock1_text, clockText(p1Clock))
    }
    if (live && turn == 1 && turnEndsAt != null) {
      views.setChronometer(R.id.koala_live_clock2, turnEndsAt.toLong(), null, true)
      views.setChronometerCountDown(R.id.koala_live_clock2, true)
      views.setViewVisibility(R.id.koala_live_clock2, android.view.View.VISIBLE)
      views.setViewVisibility(R.id.koala_live_clock2_text, android.view.View.GONE)
    } else {
      views.setViewVisibility(R.id.koala_live_clock2, android.view.View.GONE)
      views.setViewVisibility(R.id.koala_live_clock2_text, android.view.View.VISIBLE)
      views.setTextViewText(R.id.koala_live_clock2_text, clockText(p2Clock))
    }

    val statusText = when {
      !live && winner == "draw" -> "DRAW"
      !live && winner == "0" -> "$p1Name WON"
      !live && winner == "1" -> "$p2Name WON"
      !live -> "FINAL"
      turn == 0 -> "$p1Name TO MOVE"
      else -> "$p2Name TO MOVE"
    }
    views.setTextViewText(R.id.koala_live_status, statusText)
    val lastText = when {
      !live -> endReason.ifEmpty { "Final ${p1Score}-${p2Score}" }
      lastWord.isNotEmpty() -> "Last: $lastWord +$lastWordPoints"
      else -> "Live game"
    }
    views.setTextViewText(R.id.koala_live_last, lastText)

    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("koala://game/$gameId")).apply {
      setPackage(context.packageName)
      addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    }
    var flags = PendingIntent.FLAG_UPDATE_CURRENT
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) flags = flags or PendingIntent.FLAG_IMMUTABLE
    val pendingIntent = PendingIntent.getActivity(context, gameId.hashCode(), intent, flags)

    val builder = NotificationCompat.Builder(context, CHANNEL_LIVE)
      .setSmallIcon(R.drawable.koala_live_icon)
      .setContentTitle("$p1Name vs $p2Name")
      .setContentText("$p1Score - $p2Score")
      .setCustomContentView(views)
      .setCustomBigContentView(views)
      .setOngoing(live)
      .setAutoCancel(false)
      .setOnlyAlertOnce(true)
      .setSilent(true)
      .setShowWhen(false)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setCategory(NotificationCompat.CATEGORY_EVENT)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .setColor(0xFF229968.toInt())
      .setContentIntent(pendingIntent)

    try {
      NotificationManagerCompat.from(context).notify(TAG, NOTIFICATION_ID, builder.build())
    } catch (_: SecurityException) {
      // Notification permission not granted yet.
    }
  }

  fun end(context: Context, gameId: String?) {
    try {
      NotificationManagerCompat.from(context).cancel(TAG, NOTIFICATION_ID)
    } catch (_: Exception) {
      // ignore
    }
  }

  fun endAll(context: Context) {
    end(context, null)
  }
}
