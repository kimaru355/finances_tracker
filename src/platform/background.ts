import { AppRegistry } from 'react-native';
import MpesaSms from '../../modules/mpesa-sms';
import { addPurpose } from '../data/purposes';
import { getTransaction } from '../data/transactions';
import { db } from './database';
import { askForLabel, label, receive } from './messages';
import { refreshReminders } from './reminders';

/** Sent by the Kotlin module, whether or not the app is open. */
type BackgroundEvent =
  | { type: 'sms'; sender?: string; body: string; receivedAt: number }
  | { type: 'label'; transactionId: number; purposeId?: number; purposeName?: string };

async function handle(event: BackgroundEvent): Promise<void> {
  if (event.type === 'sms') {
    receive({ sender: event.sender, body: event.body, receivedAt: event.receivedAt });
    await refreshReminders();
    return;
  }

  const typed = event.purposeName?.trim();
  const purposeId = event.purposeId ?? (typed ? addPurpose(db, typed, 'out') : null);
  if (purposeId !== null) {
    label(event.transactionId, { purposeId, remember: true });
    const saved = getTransaction(db, event.transactionId);
    if (saved) MpesaSms.confirmLabel(saved.id, `Labelled as ${saved.purposeName}`);
    return;
  }
  // Nothing was typed: put the question back, which also ends the notification's spinner.
  const transaction = getTransaction(db, event.transactionId);
  if (transaction) askForLabel(transaction);
}

AppRegistry.registerHeadlessTask('MpesaBackground', () => handle);
