package expo.modules.mpesasms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import androidx.core.app.RemoteInput

/** Handles a purpose chosen or typed in the notification. JavaScript saves it, then clears the notification. */
class LabelActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val transactionId = intent.getIntExtra(LabelNotification.EXTRA_TRANSACTION, -1)
    if (transactionId < 0) return

    BackgroundTaskService.start(context, Bundle().apply {
      putString("type", "label")
      putInt("transactionId", transactionId)
      if (intent.hasExtra(LabelNotification.EXTRA_PURPOSE)) {
        putInt("purposeId", intent.getIntExtra(LabelNotification.EXTRA_PURPOSE, 0))
      }
      RemoteInput.getResultsFromIntent(intent)?.getCharSequence(LabelNotification.REPLY)?.let {
        putString("purposeName", it.toString())
      }
    })
  }
}
