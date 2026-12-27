package expo.modules.mpesasms

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.RemoteInput
import androidx.core.content.ContextCompat
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class PurposeOption : Record {
  @Field val id: Int = 0
  @Field val name: String = ""
}

class LabelRequest : Record {
  @Field val transactionId: Int = 0
  @Field val title: String = ""
  @Field val text: String = ""
  @Field val purposes: List<PurposeOption> = emptyList()
}

internal object LabelNotification {
  const val EXTRA_TRANSACTION = "transactionId"
  const val EXTRA_PURPOSE = "purposeId"
  const val REPLY = "purposeName"
  private const val CHANNEL = "payments-to-label"
  private const val TAG = "label"

  private const val CONFIRMATION_MS = 2_500L

  private fun mayNotify(context: Context) = Build.VERSION.SDK_INT < 33 ||
    ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED

  fun show(context: Context, request: LabelRequest) {
    if (!mayNotify(context)) return

    if (Build.VERSION.SDK_INT >= 26) {
      context.getSystemService(NotificationManager::class.java).createNotificationChannel(
        NotificationChannel(CHANNEL, "Payments to label", NotificationManager.IMPORTANCE_HIGH)
      )
    }

    val id = request.transactionId
    val open = PendingIntent.getActivity(
      context, id,
      Intent(Intent.ACTION_VIEW, Uri.parse("financetracker://label/$id")).setPackage(context.packageName),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    // Amounts and names stay off the lock screen when the phone hides private content.
    val lockScreen = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.ic_mpesa_label)
      .setContentTitle("New payment to label")
      .build()

    val builder = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.ic_mpesa_label)
      .setColor(0xFF0056FF.toInt())
      .setContentTitle(request.title)
      .setContentText(request.text)
      .setContentIntent(open)
      .setAutoCancel(true)
      // The bank's message can follow with the business's name; that corrects the question without a second alert.
      .setOnlyAlertOnce(true)
      .setPriority(NotificationCompat.PRIORITY_HIGH)
      .setCategory(NotificationCompat.CATEGORY_REMINDER)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(lockScreen)

    request.purposes.take(2).forEachIndexed { index, purpose ->
      builder.addAction(0, purpose.name, actionIntent(context, id, index, purpose.id, PendingIntent.FLAG_IMMUTABLE))
    }
    val reply = NotificationCompat.Action.Builder(
      0, "Something else", actionIntent(context, id, 2, null, mutableFlag())
    ).addRemoteInput(RemoteInput.Builder(REPLY).setLabel("What was it for?").build()).build()
    builder.addAction(reply)

    NotificationManagerCompat.from(context).notify(TAG, id, builder.build())
  }

  /** After a typed reply Android ignores a plain cancel, so the question has to be replaced instead. */
  fun confirm(context: Context, transactionId: Int, text: String) {
    if (!mayNotify(context)) return
    val notification = NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(R.drawable.ic_mpesa_label)
      .setColor(0xFF0056FF.toInt())
      .setContentTitle(text)
      .setSilent(true)
      .setTimeoutAfter(CONFIRMATION_MS)
      .build()
    NotificationManagerCompat.from(context).notify(TAG, transactionId, notification)
  }

  fun cancel(context: Context, transactionId: Int) {
    NotificationManagerCompat.from(context).cancel(TAG, transactionId)
  }

  /** Android fills the typed text into the intent, so that one must be mutable. */
  private fun mutableFlag() = if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0

  private fun actionIntent(context: Context, transactionId: Int, slot: Int, purposeId: Int?, flag: Int): PendingIntent {
    val intent = Intent(context, LabelActionReceiver::class.java).putExtra(EXTRA_TRANSACTION, transactionId)
    if (purposeId != null) intent.putExtra(EXTRA_PURPOSE, purposeId)
    return PendingIntent.getBroadcast(context, transactionId * 3 + slot, intent, PendingIntent.FLAG_UPDATE_CURRENT or flag)
  }
}
