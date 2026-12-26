package expo.modules.mpesasms

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.util.Log
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig

/** Runs the JavaScript task `MpesaBackground`, starting the app's JavaScript if it is not running. */
class BackgroundTaskService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val data = intent?.extras ?: return null
    return HeadlessJsTaskConfig(TASK, Arguments.fromBundle(data), TIMEOUT_MS, true)
  }

  companion object {
    private const val TASK = "MpesaBackground"
    private const val TIMEOUT_MS = 60_000L

    fun start(context: Context, data: Bundle) {
      try {
        context.startService(Intent(context, BackgroundTaskService::class.java).putExtras(data))
        acquireWakeLockNow(context)
      } catch (error: IllegalStateException) {
        // Android refused a background start. The inbox scan picks the message up when the app opens.
        Log.w("MpesaSms", "Could not start in the background", error)
      }
    }
  }
}
