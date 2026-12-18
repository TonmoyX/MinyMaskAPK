package expo.modules.callnotify

import android.app.Activity
import android.content.Context
import android.os.Bundle
import expo.modules.core.interfaces.Package
import expo.modules.core.interfaces.ReactActivityLifecycleListener

/** Cold start from the call notification: show over the lock screen before anything is drawn. Also knows when the app is on screen. */
class CallNotifyPackage : Package {
  override fun createReactActivityLifecycleListeners(activityContext: Context?): List<ReactActivityLifecycleListener> =
    listOf(object : ReactActivityLifecycleListener {
      override fun onCreate(activity: Activity, savedInstanceState: Bundle?) {
        CallNotifier.handleIntent(activity.applicationContext, activity, activity.intent, deliver = false)
      }

      override fun onResume(activity: Activity) { CallPush.appVisible = true }
      override fun onPause(activity: Activity) { CallPush.appVisible = false }
    })
}
