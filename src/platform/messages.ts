import { PermissionsAndroid, Platform } from 'react-native';
import MpesaSms from '../../modules/mpesa-sms';
import { formatKsh } from '../core/money';
import { displayName } from '../core/mpesa/party';
import { monthOf, monthRange } from '../core/time';
import { type Message, ingest } from '../data/ingest';
import { type Label, labelTransaction } from '../data/labels';
import { suggestedPurposes } from '../data/purposes';
import { getSettings, saveSettings, scanFrom } from '../data/settings';
import { type Transaction, deleteTransaction, listUnlabelled } from '../data/transactions';
import { dataChanged, db } from './database';

const { READ_SMS, RECEIVE_SMS, POST_NOTIFICATIONS } = PermissionsAndroid.PERMISSIONS;

export async function hasSmsAccess(): Promise<boolean> {
  return (await PermissionsAndroid.check(READ_SMS)) && (await PermissionsAndroid.check(RECEIVE_SMS));
}

export type Access = 'granted' | 'denied' | 'blocked';

/** `blocked` means Android will not ask again, so the user has to use the phone's settings. */
export async function requestSmsAccess(): Promise<Access> {
  const results = Object.values(await PermissionsAndroid.requestMultiple([READ_SMS, RECEIVE_SMS]));
  if (results.every((result) => result === 'granted')) return 'granted';
  return results.includes('never_ask_again') ? 'blocked' : 'denied';
}

export async function requestNotifications(): Promise<boolean> {
  if (Number(Platform.Version) < 33) return true;
  return (await PermissionsAndroid.request(POST_NOTIFICATIONS)) === 'granted';
}

/** Reads messages from this moment on. Earlier ones are left for an import. */
export function startAuto(): void {
  const now = Date.now();
  saveSettings(db, { mode: 'auto', readFrom: now, scannedTo: now });
  MpesaSms.setListening(true);
  dataChanged();
}

export function startManual(): void {
  saveSettings(db, { mode: 'manual' });
  MpesaSms.setListening(false);
  dataChanged();
}

/** Picks up anything that arrived while the phone kept the app from running. */
export async function syncInbox(): Promise<void> {
  const settings = getSettings(db);
  if (!settings.onboarded || settings.mode !== 'auto' || !(await hasSmsAccess())) return;
  const messages = await MpesaSms.readInbox(scanFrom(settings));
  if (!messages.length) return;
  const { added, unread, settled } = ingest(db, messages);
  settled.forEach((id) => MpesaSms.cancelLabelRequest(id));
  saveSettings(db, { scannedTo: Math.max(settings.scannedTo, messages[messages.length - 1].receivedAt) });
  if (added || unread || settled.length) dataChanged();
}

export type ImportRange = 'month' | 'all';

const CHUNK = 50;

/** Reads past messages. They are filed as imported, so none of them prompts or is labelled by itself. */
export async function importPast(range: ImportRange, onProgress: (done: number, total: number) => void): Promise<number> {
  const now = Date.now();
  const { year, month } = monthOf(now);
  const since = range === 'all' ? 0 : monthRange(year, month)[0] - 1;
  const { readFrom } = getSettings(db);
  const messages = (await MpesaSms.readInbox(since)).filter((message) => message.receivedAt <= readFrom);

  let added = 0;
  for (let start = 0; start < messages.length; start += CHUNK) {
    added += ingest(db, messages.slice(start, start + CHUNK), { imported: true }).added;
    onProgress(Math.min(start + CHUNK, messages.length), messages.length);
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  dataChanged();
  return added;
}

export function askForLabel(transaction: Transaction): void {
  const { partyKind: kind, partyName: name, partyDetail: detail, partyVia: via } = transaction;
  const who = name === null ? '' : ` to ${displayName({ kind, name, detail, via })}`;
  MpesaSms.showLabelRequest({
    transactionId: transaction.id,
    title: `${formatKsh(transaction.amount)}${who}`,
    text: 'What was it for? You’ll only be asked once.',
    purposes: suggestedPurposes(db).map(({ id, name }) => ({ id, name })),
  });
}

/** Files a message that has just arrived. It may ask about a recipient, or settle what an earlier message asked. */
export function receive(message: Message): void {
  const { toLabel, settled } = ingest(db, [message]);
  settled.forEach((id) => MpesaSms.cancelLabelRequest(id));
  toLabel.forEach(askForLabel);
  dataChanged();
}

/** Labels a transaction and clears the notifications this settles. Returns how many others were labelled too. */
export function label(id: number, choice: Label): number {
  const waiting = listUnlabelled(db, { imported: false }).map((transaction) => transaction.id);
  const { alsoLabelled } = labelTransaction(db, id, choice);
  const left = new Set(listUnlabelled(db).map((transaction) => transaction.id));
  waiting.filter((other) => !left.has(other)).forEach((other) => MpesaSms.cancelLabelRequest(other));
  dataChanged();
  return alsoLabelled;
}

export function remove(id: number): void {
  deleteTransaction(db, id);
  MpesaSms.cancelLabelRequest(id);
  dataChanged();
}
