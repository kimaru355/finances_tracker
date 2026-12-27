package expo.modules.mpesasms

import android.content.Context
import android.provider.Telephony

internal object MpesaMessages {
  private const val PREFERENCES = "mpesa_sms"
  private const val LISTENING = "listening"

  /** Keep in step with BANKS in src/core/bank/layouts.ts, which reads what they send. */
  private val BANKS = listOf(
    "KCB", "IANDMBANK", "LOOP", "EQUITY BANK", "COOPBANK", "ACCESSBANK", "NBK", "SKYLINE", "PESALINK"
  )

  /** Matching the sender name exactly stops a message from an ordinary number posing as M-Pesa or a bank. */
  private val SENDERS = (listOf("MPESA", "M-PESA", BuildConfig.TEST_SENDER) + BANKS).filter { it.isNotEmpty() }

  fun isSupported(sender: String?): Boolean =
    sender != null && SENDERS.any { it.equals(sender.trim().removePrefix("+"), ignoreCase = true) }

  fun isListening(context: Context): Boolean =
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE).getBoolean(LISTENING, false)

  fun setListening(context: Context, enabled: Boolean) {
    context.getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE)
      .edit().putBoolean(LISTENING, enabled).apply()
  }

  /** The query itself asks only for messages from M-Pesa and the banks, so no others are ever loaded. */
  fun readInbox(context: Context, since: Long): List<Map<String, Any>> {
    val messages = mutableListOf<Map<String, Any>>()
    context.contentResolver.query(
      Telephony.Sms.Inbox.CONTENT_URI,
      arrayOf(Telephony.Sms.BODY, Telephony.Sms.DATE, Telephony.Sms.ADDRESS),
      "${Telephony.Sms.DATE} > ? AND UPPER(${Telephony.Sms.ADDRESS}) IN (${SENDERS.joinToString { "?" }})",
      arrayOf(since.toString(), *SENDERS.toTypedArray()),
      "${Telephony.Sms.DATE} ASC"
    )?.use { cursor ->
      while (cursor.moveToNext()) {
        val body = cursor.getString(0) ?: continue
        messages.add(mapOf("sender" to cursor.getString(2).trim(), "body" to body, "receivedAt" to cursor.getLong(1).toDouble()))
      }
    }
    return messages
  }
}
