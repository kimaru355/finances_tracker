package expo.modules.mpesasms

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MpesaSmsModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("MpesaSms")

    Function("setListening") { enabled: Boolean -> MpesaMessages.setListening(context, enabled) }

    AsyncFunction("readInbox") { since: Double -> MpesaMessages.readInbox(context, since.toLong()) }

    Function("showLabelRequest") { request: LabelRequest -> LabelNotification.show(context, request) }

    Function("cancelLabelRequest") { transactionId: Int -> LabelNotification.cancel(context, transactionId) }

    Function("confirmLabel") { transactionId: Int, text: String -> LabelNotification.confirm(context, transactionId, text) }
  }
}
