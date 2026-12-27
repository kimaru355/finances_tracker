import { type Bank, bankOf, parseBank } from '../core/bank/parse';
import { parseMpesa } from '../core/mpesa/parse';
import { isAirtime, savingsAccount } from '../core/mpesa/party';
import type { ParsedParty, ParsedTransaction } from '../core/mpesa/types';
import { fileMovement, fileOtherSide, linkToBank } from './bank';
import type { Db } from './db';
import { automaticLabel, fileUnlabelled } from './labels';
import { saveParty } from './parties';
import { getSettings } from './settings';
import { type Transaction, getTransaction } from './transactions';

export interface Message {
  /** Who sent it. Anyone but a bank is taken for M-Pesa, since no one else's messages are read. */
  sender?: string | null;
  body: string;
  receivedAt: number;
}

export interface IngestResult {
  added: number;
  unread: number;
  /** Payments whose recipient is not remembered, so the user should be asked. */
  toLabel: Transaction[];
  /** Payments asked about before that no longer need an answer. */
  settled: number[];
}

/** Returns the new id, or null when this transaction is already known. */
function saveTransaction(db: Db, parsed: ParsedTransaction, imported: boolean): number | null {
  if (db.get('SELECT id FROM transactions WHERE code = ? AND kind = ? AND bank IS NULL', parsed.code, parsed.kind)) return null;

  const partyId = parsed.party && saveParty(db, parsed.party);
  // Past messages stay unlabelled, apart from airtime, until the user chooses to use what is remembered.
  const rule = parsed.party && partyId !== null && parsed.direction !== 'none'
    ? automaticLabel(db, parsed.party, partyId, parsed.direction, !imported) : null;
  const reversed = parsed.kind !== 'fuliza' && db.get('SELECT code FROM reversals WHERE reverses = ?', parsed.code) ? 1 : 0;

  return db.run(
    `INSERT INTO transactions (code, kind, direction, amount, fee, occurred_at, party_id, purpose_id, own, reversed, imported)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    parsed.code, parsed.kind, parsed.direction, parsed.amount, parsed.fee, parsed.occurredAt, partyId,
    rule?.type === 'purpose' ? rule.purposeId : null, rule?.type === 'own' ? 1 : 0, reversed, imported ? 1 : 0,
  ).lastInsertRowId;
}

/** Short and stable, so an unread message is recognised without keeping its text. */
export function fingerprint(body: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < body.length; i++) {
    a = Math.imul(a ^ body.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ body.charCodeAt(i), 1597334677);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${body.length}`;
}

/** The same text this close together is one message seen twice: as it arrived, and in an inbox scan. */
const SAME_MESSAGE = 6 * 3_600_000;

/** True when an M-Pesa transaction the message quotes is already filed, so nothing is missing from the records. */
const quotesKnownCode = (db: Db, body: string) =>
  (body.match(/\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\b/g) ?? []).some((code) => db.get('SELECT id FROM transactions WHERE code = ?', code));

/** Ids of the transactions it added or changed. Null when the app cannot read it. */
function fileBank(db: Db, bank: Bank, { body, receivedAt }: Message, imported: boolean): { added: number | null; changed: number[] } | null {
  const nothing = { added: null, changed: [] };
  const id = fingerprint(body);
  if (db.get('SELECT id FROM bank_messages WHERE id = ? AND ABS(received_at - ?) < ?', id, receivedAt, SAME_MESSAGE)) return nothing;
  const parsed = parseBank(bank, body, receivedAt);
  if (parsed.type === 'ignored') return nothing;
  if (parsed.type === 'unrecognised') return quotesKnownCode(db, body) ? nothing : null;

  db.run('INSERT INTO bank_messages (id, received_at) VALUES (?, ?)', id, receivedAt);
  return parsed.type === 'movement' ? fileMovement(db, bank, parsed, imported)
    : { added: null, changed: fileOtherSide(db, parsed, imported) };
}

/** As fileBank, for a message from M-Pesa. */
function fileMpesa(db: Db, { body, receivedAt }: Message, imported: boolean): { added: number | null; changed: number[] } | null {
  const parsed = parseMpesa(body, receivedAt);
  if (parsed.type === 'unrecognised') return null;
  if (parsed.type === 'transaction') {
    const added = saveTransaction(db, parsed.transaction, imported);
    return { added, changed: added === null ? [] : linkToBank(db, parsed.transaction.code, imported) };
  }
  if (parsed.type === 'reversal') {
    db.run('INSERT OR IGNORE INTO reversals (code, reverses, occurred_at) VALUES (?, ?, ?)', parsed.code, parsed.reverses, parsed.occurredAt);
    db.run(`UPDATE transactions SET reversed = 1 WHERE code = ? AND kind != 'fuliza'`, parsed.reverses);
  }
  return { added: null, changed: [] };
}

export function ingest(db: Db, messages: Message[], { imported = false } = {}): IngestResult {
  return db.transaction(() => {
    const added = new Set<number>();
    const touched = new Set<number>();
    let unread = 0;

    for (const message of messages) {
      const { sender, body, receivedAt } = message;
      const id = fingerprint(body);
      const waiting = db.get<{ body: string }>('SELECT body FROM unread_messages WHERE id = ?', id);
      if (waiting?.body === '') continue; // The user has already added or dismissed it.

      const bank = bankOf(sender);
      const filed = bank ? fileBank(db, bank, message, imported) : fileMpesa(db, message, imported);
      if (!filed) {
        unread += db.run('INSERT OR IGNORE INTO unread_messages (id, body, received_at, sender) VALUES (?, ?, ?, ?)', id, body, receivedAt, bank && sender!).changes;
        continue;
      }
      // Set aside by a version of the app that could not read it.
      if (waiting) db.run('DELETE FROM unread_messages WHERE id = ?', id);
      if (filed.added !== null) added.add(filed.added);
      for (const changed of [filed.added, ...filed.changed]) if (changed !== null) touched.add(changed);
    }

    const result: IngestResult = { added: [...added].filter((id) => getTransaction(db, id)).length, unread, toLabel: [], settled: [] };
    if (imported) return result;
    for (const id of touched) {
      const t = getTransaction(db, id);
      if (t && t.direction === 'out' && !t.own && !t.reversed && t.purposeId === null) result.toLabel.push(t);
      else if (!added.has(id)) result.settled.push(id);
    }
    return result;
  });
}

export interface UnreadMessage {
  id: string;
  /** The bank's sender name, or null for M-Pesa. */
  sender: string | null;
  body: string;
  receivedAt: number;
}

export function listUnread(db: Db): UnreadMessage[] {
  return db.all(`SELECT id, sender, body, received_at AS receivedAt FROM unread_messages WHERE body != '' ORDER BY received_at DESC`);
}

/** Brings what an older version stored up to date with what this one can read. Safe to run at every start. */
export function refile(db: Db): void {
  const { readFrom } = getSettings(db);
  const waiting = listUnread(db);
  ingest(db, waiting.filter((message) => message.receivedAt <= readFrom), { imported: true });
  ingest(db, waiting.filter((message) => message.receivedAt > readFrom));

  db.transaction(() => {
    for (const party of db.all<ParsedParty & { id: number }>('SELECT id, key, kind, name, detail FROM parties')) {
      // The rule is only for what the user has not chosen a label for, and never replaces one.
      if (isAirtime(party)) {
        const label = automaticLabel(db, party, party.id, 'out', false);
        if (label) fileUnlabelled(db, party.id, 'out', label, false);
      }
      const savings = savingsAccount(party);
      if (!savings || savings.key === party.key) continue;
      db.run(`UPDATE transactions SET kind = 'transfer', direction = 'none', purpose_id = NULL, own = 0, party_id = ? WHERE party_id = ?`,
        saveParty(db, savings), party.id);
      db.run('DELETE FROM rules WHERE party_id = ?', party.id);
      db.run('DELETE FROM parties WHERE id = ?', party.id);
    }
  });
}

/** Erases the text and stops listing the message. */
export function resolveUnread(db: Db, id: string): void {
  db.run(`UPDATE unread_messages SET body = '' WHERE id = ?`, id);
}
