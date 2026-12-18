package expo.modules.callnotify

import android.app.Activity
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.Build
import android.view.WindowManager
import androidx.core.app.NotificationCompat
import androidx.core.app.Person

/**
 * Incoming-call notification, the way phone apps ring:
 *  - screen on (home screen / another app): a heads-up call notification with Decline / Answer that stays until
 *    the call is answered, declined or stops ringing;
 *  - screen off or locked: the full-screen intent wakes the screen with the incoming call screen
 *    (IncomingCallActivity — not the app) over the lock screen; only Accept opens the app.
 * Taps come back as "actions" (accept / decline / open) — delivered to JS as an event, or kept until JS asks.
 */
object CallNotifier {
  const val EXTRA_ACTION = "ds_call_action"
  const val EXTRA_CALL_ID = "ds_call_id"
  const val EXTRA_CONVERSATION_ID = "ds_call_conversation"
  const val EXTRA_KIND = "ds_call_kind"
  const val EXTRA_NAME = "ds_call_name"
  const val EXTRA_AVATAR = "ds_call_avatar"
  const val EXTRA_GROUP = "ds_call_group"
  const val EXTRA_DECLINE_KEY = "ds_call_decline_key"
  private const val TAG = "ds_incoming_call"

  /** Set while JS listens for actions. */
  var listener: ((Map<String, Any?>) -> Unit)? = null
  private var pending: Map<String, Any?>? = null

  private fun notificationId(callId: String) = callId.hashCode()

  private fun channelId(sound: Boolean, vibrate: Boolean) = "ring_s${if (sound) 1 else 0}v${if (vibrate) 1 else 0}"

  private fun ensureChannel(ctx: Context, sound: Boolean, vibrate: Boolean): String {
    val id = channelId(sound, vibrate)
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return id
    val nm = ctx.getSystemService(NotificationManager::class.java) ?: return id
    if (nm.getNotificationChannel(id) != null) return id
    val style = when {
      sound && vibrate -> ""
      sound -> " (no vibration)"
      vibrate -> " (vibrate only)"
      else -> " (silent)"
    }
    val ch = NotificationChannel(id, "Incoming calls$style", NotificationManager.IMPORTANCE_HIGH).apply {
      description = "Rings when someone calls you on MinyMask"
      lockscreenVisibility = Notification.VISIBILITY_PUBLIC
      setShowBadge(false)
      setBypassDnd(true)
      if (sound) {
        setSound(
          RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE),
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build(),
        )
      } else {
        setSound(null, null)
      }
      enableVibration(vibrate)
      if (vibrate) vibrationPattern = longArrayOf(0, 1000, 800, 1000, 800)
    }
    nm.createNotificationChannel(ch)
    return id
  }

  fun smallIcon(ctx: Context): Int {
    val res = ctx.resources.getIdentifier("notification_icon", "drawable", ctx.packageName)
    return if (res != 0) res else ctx.applicationInfo.icon
  }

  /** Opens the app to pick this call up. `call` carries the call's extras. */
  fun acceptIntent(ctx: Context, call: Intent): Intent? {
    val launch = ctx.packageManager.getLaunchIntentForPackage(ctx.packageName) ?: return null
    launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
    call.extras?.let { launch.putExtras(it) }
    launch.putExtra(EXTRA_ACTION, "accept")
    return launch
  }

  /** The incoming call screen (not the app): shown full screen when the phone is off / locked, or on a tap. */
  private fun callScreenIntent(ctx: Context, call: Intent, request: Int): PendingIntent {
    val i = Intent(ctx, IncomingCallActivity::class.java).putExtras(call)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_USER_ACTION)
    return PendingIntent.getActivity(ctx, request, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
  }

  /** "Incoming voice call" / "Incoming group video call" */
  fun label(kind: String, group: Boolean) = "Incoming ${if (group) "group " else ""}${if (kind == "video") "video" else "voice"} call"

  fun show(
    ctx: Context, callId: String, conversationId: String, kind: String, name: String, avatarUrl: String, sound: Boolean, vibrate: Boolean,
    group: Boolean = false, declineKey: String = "", timeoutMs: Long = 60_000,
  ) {
    val channel = ensureChannel(ctx, sound, vibrate)
    val id = notificationId(callId)
    val call = Intent().apply {
      putExtra(EXTRA_CALL_ID, callId)
      putExtra(EXTRA_CONVERSATION_ID, conversationId)
      putExtra(EXTRA_KIND, kind)
      putExtra(EXTRA_NAME, name)
      putExtra(EXTRA_AVATAR, avatarUrl)
      putExtra(EXTRA_GROUP, group)
      putExtra(EXTRA_DECLINE_KEY, declineKey)
    }
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    val open = callScreenIntent(ctx, call, id)
    val answer = PendingIntent.getActivity(ctx, id + 1, acceptIntent(ctx, call) ?: return, flags)
    val decline = PendingIntent.getBroadcast(ctx, id + 2, Intent(ctx, CallActionReceiver::class.java).setAction("decline").putExtras(call), flags)
    val caller = Person.Builder().setName(name.ifBlank { "MinyMask" }).setImportant(true).build()
    val builder = NotificationCompat.Builder(ctx, channel)
      .setSmallIcon(smallIcon(ctx))
      .setColor(0xFF7C6CF0.toInt())
      .setContentTitle(name.ifBlank { "MinyMask" })
      .setContentText(label(kind, group))
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setOnlyAlertOnce(false)
      .setTimeoutAfter(timeoutMs)
      .setContentIntent(open)
      .setFullScreenIntent(open, true)
      .setStyle(NotificationCompat.CallStyle.forIncomingCall(caller, decline, answer))
    if (!sound) builder.setSilent(!vibrate)
    val n = builder.build()
    if (sound) n.flags = n.flags or Notification.FLAG_INSISTENT // ring until answered / declined, like a phone call
    try {
      ctx.getSystemService(NotificationManager::class.java)?.notify(TAG, id, n)
    } catch (_: SecurityException) {
      // notifications not allowed
    }
  }

  fun cancel(ctx: Context, callId: String) {
    ctx.getSystemService(NotificationManager::class.java)?.cancel(TAG, notificationId(callId))
    IncomingCallActivity.finishFor(callId)
  }

  /**
   * Declined on the notification or the call screen (`call` carries the call's extras). Rung by a push → straight to the
   * server; rung by the app's own background service (older builds' way) → JS passes it on. A group just keeps going.
   */
  fun decline(ctx: Context, call: Intent, done: () -> Unit) {
    val callId = call.getStringExtra(EXTRA_CALL_ID) ?: return done()
    cancel(ctx, callId)
    if (call.getBooleanExtra(EXTRA_GROUP, false)) return done()
    val key = call.getStringExtra(EXTRA_DECLINE_KEY)
    if (!key.isNullOrEmpty()) return CallPush.decline(ctx, callId, key, done)
    dispatch(describe(call, "decline"))
    done()
  }

  /** A tap, as JS gets it. */
  private fun describe(call: Intent, action: String): Map<String, Any?> = mapOf(
    "action" to action,
    "callId" to call.getStringExtra(EXTRA_CALL_ID),
    "conversationId" to call.getStringExtra(EXTRA_CONVERSATION_ID),
    "kind" to call.getStringExtra(EXTRA_KIND),
    "name" to call.getStringExtra(EXTRA_NAME),
    "group" to call.getBooleanExtra(EXTRA_GROUP, false),
  )

  fun cancelAll(ctx: Context) {
    IncomingCallActivity.finishFor(null)
    val nm = ctx.getSystemService(NotificationManager::class.java) ?: return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
      nm.activeNotifications.filter { it.tag == TAG }.forEach { nm.cancel(TAG, it.id) }
    }
  }

  /** An action from a tap: to JS now if it's listening, otherwise kept until it asks (cold start). */
  fun dispatch(action: Map<String, Any?>) {
    val l = listener
    if (l != null) l(action) else pending = action
  }

  fun takePending(): Map<String, Any?>? {
    val p = pending
    pending = null
    return p
  }

  /** The app was opened by the call notification → read the action (once) and show over the lock screen. */
  fun handleIntent(ctx: Context, activity: Activity?, intent: Intent?, deliver: Boolean) {
    if (intent == null) return
    val action = intent.getStringExtra(EXTRA_ACTION) ?: return
    val callId = intent.getStringExtra(EXTRA_CALL_ID) ?: return
    val data = describe(intent, action)
    intent.removeExtra(EXTRA_ACTION) // a recreated activity mustn't repeat it
    if (action == "accept") cancel(ctx, callId)
    if (activity != null) showOverLockScreen(activity, true)
    if (deliver) dispatch(data) else pending = data
  }

  fun showOverLockScreen(activity: Activity, on: Boolean) {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      activity.setShowWhenLocked(on)
      activity.setTurnScreenOn(on)
    } else {
      @Suppress("DEPRECATION")
      val flags = WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
      if (on) activity.window.addFlags(flags) else activity.window.clearFlags(flags)
    }
    if (on) activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    else activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
  }

  fun isLocked(ctx: Context): Boolean =
    ctx.getSystemService(KeyguardManager::class.java)?.isKeyguardLocked == true
}
