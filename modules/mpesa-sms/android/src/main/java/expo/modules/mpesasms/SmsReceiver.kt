package expo.modules.mpesasms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.Telephony

class SmsReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
    if (!MpesaMessages.isListening(context)) return

    val parts = Telephony.Sms.Intents.getMessagesFromIntent(intent) ?: return
    val first = parts.firstOrNull() ?: return
    val sender = first.originatingAddress
    if (!MpesaMessages.isSupported(sender)) return

    BackgroundTaskService.start(context, Bundle().apply {
      putString("type", "sms")
      putString("sender", sender?.trim())
      putString("body", parts.joinToString("") { it.messageBody ?: "" })
      putDouble("receivedAt", System.currentTimeMillis().toDouble())
    })
  }
}
