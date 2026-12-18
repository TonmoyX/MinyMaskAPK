package expo.modules.callnotify

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import org.json.JSONException
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Calls by Firebase push, without the app: the phone rings within a moment even when the app is closed, because
 * nothing of the app (React Native, its socket) has to start. The backend sends these (BackendMM lib/realtime):
 *  - `call`      ring: callId, conversationId, kind, name, avatarUrl, and group or declineKey
 *  - `call_end`  stop ringing: callId, reason ("missed" leaves a "Missed call" notification), name, kind
 */
object CallPush {
  private const val PREFS = "ds_call_push"
  private const val RING_MS = 47_000L // the server stops a call that isn't answered after 45 s

  /** The app's screen is showing: it rings by itself over its live connection. */
  @Volatile var appVisible = false

  private val ringing = HashSet<String>()
  private val over = HashSet<String>()

  private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  /** From JS while signed in (and off at sign-out), so a push can be handled without it. */
  fun configure(ctx: Context, on: Boolean, apiUrl: String, sound: Boolean, vibrate: Boolean) {
    prefs(ctx).edit().putBoolean("on", on).putString("api", apiUrl).putBoolean("sound", sound).putBoolean("vibrate", vibrate).apply()
  }

  /** Handles a call push; false when it's something else. Safe to call twice with the same push. */
  @Synchronized
  fun handle(ctx: Context, d: JSONObject): Boolean {
    val type = d.optString("type")
    if (type != "call" && type != "call_end") return false
    val callId = d.optString("callId")
    val p = prefs(ctx)
    if (callId.isEmpty() || !p.getBoolean("on", false)) return true
    val conversationId = d.optString("conversationId")
    val kind = d.optString("kind", "audio")
    val name = d.optString("name")
    if (type == "call") {
      // Pushes can arrive out of order: never start ringing for a call that is already over
      if (appVisible || callId in over || !ringing.add(callId)) return true
      CallNotifier.show(
        ctx, callId, conversationId, kind, name, d.optString("avatarUrl"),
        p.getBoolean("sound", true), p.getBoolean("vibrate", false),
        group = d.optBoolean("group"), declineKey = d.optString("declineKey"), timeoutMs = RING_MS,
      )
    } else {
      ringing.remove(callId)
      if (!over.add(callId)) return true
      CallNotifier.cancel(ctx, callId)
      if (d.optString("reason") == "missed" && !appVisible) showMissed(ctx, callId, conversationId, kind, name, d.optBoolean("group"))
    }
    return true
  }

  private fun showMissed(ctx: Context, callId: String, conversationId: String, kind: String, name: String, group: Boolean) {
    val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && nm.getNotificationChannel("default") == null) {
      nm.createNotificationChannel(NotificationChannel("default", "General", NotificationManager.IMPORTANCE_HIGH))
    }
    val open = Intent(Intent.ACTION_VIEW, Uri.parse("minymask://messages/${Uri.encode(conversationId)}"))
      .setPackage(ctx.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    val id = "missed-$callId".hashCode()
    val text = if (group) "You missed a group ${if (kind == "video") "video " else ""}call" else "$name tried to ${if (kind == "video") "video " else ""}call you"
    val n: Notification = NotificationCompat.Builder(ctx, "default")
      .setSmallIcon(CallNotifier.smallIcon(ctx))
      .setColor(0xFF7C6CF0.toInt())
      .setContentTitle(if (group) "Missed call · $name" else "Missed call")
      .setContentText(text)
      .setCategory(NotificationCompat.CATEGORY_MISSED_CALL)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setAutoCancel(true)
      .setContentIntent(PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
      .build()
    try {
      nm.notify("ds_missed_call", id, n)
    } catch (_: SecurityException) {
      // notifications not allowed
    }
  }

  /** Tells the server "declined" straight from the notification; the app stays closed. */
  fun decline(ctx: Context, callId: String, key: String, done: () -> Unit) {
    val api = prefs(ctx).getString("api", null)
    if (api.isNullOrEmpty()) return done()
    Thread {
      for (attempt in 1..2) {
        try {
          val conn = URL("$api/api/v1/calls/${Uri.encode(callId)}/decline").openConnection() as HttpURLConnection
          conn.requestMethod = "POST"
          conn.connectTimeout = 4000
          conn.readTimeout = 4000
          conn.doOutput = true
          conn.setRequestProperty("Content-Type", "application/json")
          conn.setRequestProperty("X-Client", "mobile")
          conn.outputStream.use { it.write(JSONObject().put("key", key).toString().toByteArray()) }
          val code = conn.responseCode
          conn.disconnect()
          if (code < 500) break
        } catch (_: Exception) {
          // once more, then the call simply rings out on the caller's side
        }
      }
      done()
    }.start()
  }
}

/**
 * Sees each Firebase push before expo-notifications does. Call pushes end here; everything else goes on to it (and
 * from there to lib/push-task). Expo's push service puts the `data` we sent in "body", as JSON.
 */
class CallPushReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val data = try {
      JSONObject(intent.getStringExtra("body") ?: return)
    } catch (_: JSONException) {
      return
    }
    if (CallPush.handle(context.applicationContext, data) && isOrderedBroadcast) {
      resultCode = Activity.RESULT_OK
      abortBroadcast()
    }
  }
}
