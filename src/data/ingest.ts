import { parseMpesa } from '../core/mpesa/parse';
import type { ParsedParty, ParsedTransaction } from '../core/mpesa/types';
import type { Db } from './db';
import { getPartyRule } from './labels';
import { type Transaction, getTransaction } from './transactions';

export interface Message {
  body: string;
  receivedAt: number;
}

export interface IngestResult {
  added: number;
  unread: number;
  /** New payments whose recipient is not remembered, so the user should be asked. */
  toLabel: Transaction[];
}

function saveParty(db: Db, party: ParsedParty): number {
  db.run('INSERT INTO parties (key, kind, name, detail) VALUES (?, ?, ?, ?) ON CONFLICT (key) DO UPDATE SET name = excluded.name',
    party.key, party.kind, party.name, party.detail);
  return db.get<{ id: number }>('SELECT id FROM parties WHERE key = ?', party.key)!.id;
}

/** Returns the new id, or null when this transaction is already known. */
function saveTransaction(db: Db, parsed: ParsedTransaction, imported: boolean): number | null {
  if (db.get('SELECT id FROM transactions WHERE code = ? AND kind = ?', parsed.code, parsed.kind)) return null;

  const partyId = parsed.party && saveParty(db, parsed.party);
  // Past messages stay unlabelled until the user chooses to use what is remembered.
  const rule = !imported && partyId && parsed.direction !== 'none' ? getPartyRule(db, partyId, parsed.direction) : null;
  const reversed = parsed.kind !== 'fuliza' && db.get('SELECT code FROM reversals WHERE reverses = ?', parsed.code) ? 1 : 0;

  return db.run(
    `INSERT INTO transactions (code, kind, direction, amount, fee, occurred_at, party_id, purpose_id, own, reversed, imported)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    parsed.code, parsed.kind, parsed.direction, parsed.amount, parsed.fee, parsed.occurredAt, partyId,
    rule?.type === 'purpose' ? rule.purposeId : null, rule?.type === 'own' ? 1 : 0, reversed, imported ? 1 : 0,
  ).lastInsertRowId;
}

/** Short and stable, so an unread message is recognised without keeping its text. */
function fingerprint(body: string): string {
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < body.length; i++) {
    a = Math.imul(a ^ body.charCodeAt(i), 2654435761);
    b = Math.imul(b ^ body.charCodeAt(i), 1597334677);
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${body.length}`;
}

export function ingest(db: Db, messages: Message[], { imported = false } = {}): IngestResult {
  return db.transaction(() => {
    const result: IngestResult = { added: 0, unread: 0, toLabel: [] };
    const addedIds: number[] = [];

    for (const { body, receivedAt } of messages) {
      const parsed = parseMpesa(body, receivedAt);
      if (parsed.type === 'transaction') {
        const id = saveTransaction(db, parsed.transaction, imported);
        if (id !== null) addedIds.push(id);
      } else if (parsed.type === 'reversal') {
        db.run('INSERT OR IGNORE INTO reversals (code, reverses, occurred_at) VALUES (?, ?, ?)', parsed.code, parsed.reverses, parsed.occurredAt);
        db.run(`UPDATE transactions SET reversed = 1 WHERE code = ? AND kind != 'fuliza'`, parsed.reverses);
      } else if (parsed.type === 'unrecognised') {
        result.unread += db.run('INSERT OR IGNORE INTO unread_messages (id, body, received_at) VALUES (?, ?, ?)', fingerprint(body), body, receivedAt).changes;
      }
    }

    result.added = addedIds.length;
    if (!imported) {
      result.toLabel = addedIds
        .map((id) => getTransaction(db, id)!)
        .filter((t) => t.direction === 'out' && !t.own && !t.reversed && t.purposeId === null);
    }
    return result;
  });
}

export interface UnreadMessage {
  id: string;
  body: string;
  receivedAt: number;
}

export function listUnread(db: Db): UnreadMessage[] {
  return db.all(`SELECT id, body, received_at AS receivedAt FROM unread_messages WHERE body != '' ORDER BY received_at DESC`);
}

/** Erases the text and stops listing the message. */
export function resolveUnread(db: Db, id: string): void {
  db.run(`UPDATE unread_messages SET body = '' WHERE id = ?`, id);
}
