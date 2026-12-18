package expo.modules.callnotify

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/** "Decline" on the call notification: stop ringing without opening the app and tell the server (see CallNotifier.decline). */
class CallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val pending = goAsync() // keeps the process alive for the request
    CallNotifier.decline(context.applicationContext, intent) { pending.finish() }
  }
}
