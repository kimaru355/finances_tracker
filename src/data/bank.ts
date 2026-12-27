import type { Bank, BankMessage } from '../core/bank/parse';
import { ownAccount } from '../core/mpesa/party';
import type { Db } from './db';
import { automaticLabel, getPartyRule, setPartyRule } from './labels';
import { nameParty, saveParty } from './parties';
import { getSettings, saveSettings } from './settings';

type Movement = Extract<BankMessage, { type: 'movement' }>;
type OtherSide = Extract<BankMessage, { type: 'other-side' }>;

/** Reports of one PesaLink transfer arrive within minutes of each other. */
const PESALINK_WINDOW = 30 * 60_000;

interface Linked {
  id: number;
  direction: string;
  partyId: number | null;
  partyKind: string | null;
}

/** The M-Pesa transaction with this code. A Fuliza notice repeats its payment's code, so those are left out. */
const mpesaSide = (db: Db, code: string) => db.get<Linked>(
  `SELECT t.id, t.direction, t.party_id AS partyId, p.kind AS partyKind
   FROM transactions t LEFT JOIN parties p ON p.id = t.party_id
   WHERE t.code = ? AND t.bank IS NULL AND t.kind NOT IN ('fuliza', 'fuliza_repayment')`, code);

/** Names the business or person behind an M-Pesa transaction. */
function nameOtherSide(db: Db, code: string, imported: boolean): number | null {
  const mpesa = mpesaSide(db, code);
  const other = mpesa && db.get<{ key: string; kind: 'person' | 'business' | 'paybill'; name: string; detail: string | null }>(
    'SELECT key, kind, name, detail FROM other_sides WHERE code = ? AND direction = ?', code, mpesa.direction);
  if (!mpesa || !other) return null;

  if (mpesa.direction === 'out') {
    // Only a paybill can be shared. A till's own name is already the business's.
    if (mpesa.partyKind !== 'paybill') return null;
    nameParty(db, mpesa.partyId!, other.name);
    return mpesa.id;
  }
  // Everyone paying from the same bank shares its sender name, so the payer becomes a party of their own.
  const partyId = saveParty(db, other);
  db.run('UPDATE transactions SET party_id = ? WHERE id = ?', partyId, mpesa.id);
  if (!imported) {
    // Any label so far came from what is remembered for the bank's shared name, seconds ago.
    const rule = automaticLabel(db, other, partyId, 'in', true);
    db.run('UPDATE transactions SET purpose_id = ?, own = ? WHERE id = ?', rule?.type === 'purpose' ? rule.purposeId : null, rule?.type === 'own' ? 1 : 0, mpesa.id);
  }
  return mpesa.id;
}

/**
 * The bank and M-Pesa both report money the user moves between the two. The M-Pesa record stays, as a move
 * between their own accounts, and the bank's goes.
 */
function joinOwnTransfer(db: Db, code: string): number[] {
  const mpesa = mpesaSide(db, code);
  const bank = db.get<{ id: number; direction: string; fee: number; bank: string; partyKey: string | null }>(
    `SELECT t.id, t.direction, t.fee, t.bank, p.key AS partyKey FROM transactions t LEFT JOIN parties p ON p.id = t.party_id
     WHERE t.code = ? AND t.kind = 'bank'`, code);
  if (!mpesa || !bank || mpesa.direction === 'none' || mpesa.direction === bank.direction) return [];

  db.run('UPDATE transactions SET deleted = 1 WHERE id = ?', bank.id);
  db.run('UPDATE transactions SET own = 1, purpose_id = NULL, fee = fee + ? WHERE id = ?', bank.fee, mpesa.id);
  if (mpesa.direction === 'in') {
    db.run('UPDATE transactions SET party_id = ? WHERE id = ?', saveParty(db, ownAccount(bank.bank)), mpesa.id);
  } else if (mpesa.partyId !== null) {
    nameParty(db, mpesa.partyId, bank.bank);
    if (getPartyRule(db, mpesa.partyId, 'out')?.type !== 'own') setPartyRule(db, mpesa.partyId, 'out', { type: 'own' });
  }

  const phone = bank.partyKey?.startsWith('phone:') ? bank.partyKey.slice('phone:'.length) : null;
  const { ownPhones } = getSettings(db);
  if (phone && !ownPhones.includes(phone)) saveSettings(db, { ownPhones: [...ownPhones, phone] });
  return [bank.id, mpesa.id];
}

/** Call after saving an M-Pesa transaction, in case its bank message came first. Returns what changed. */
export function linkToBank(db: Db, code: string, imported: boolean): number[] {
  const named = nameOtherSide(db, code, imported);
  return [...(named === null ? [] : [named]), ...joinOwnTransfer(db, code)];
}

export function fileOtherSide(db: Db, { code, direction, bankRef, party }: OtherSide, imported: boolean): number[] {
  db.run('INSERT OR IGNORE INTO other_sides (code, direction, key, kind, name, detail, bank_ref) VALUES (?, ?, ?, ?, ?, ?, ?)',
    code, direction, party.key, party.kind, party.name, party.detail, bankRef);
  // KCB confirms a transfer to M-Pesa under its own reference, and this message ties the two together.
  if (bankRef) db.run('UPDATE OR IGNORE transactions SET code = ? WHERE code = ? AND bank IS NOT NULL', code, bankRef);
  return linkToBank(db, code, imported);
}

/** Null when M-Pesa or another bank already reported it. */
function add(db: Db, bank: Bank, movement: Movement, imported: boolean): number | null {
  const { kind, direction, amount, fee, occurredAt, party } = movement;
  const code = movement.code
    && (db.get<{ code: string }>('SELECT code FROM other_sides WHERE bank_ref = ?', movement.code)?.code ?? movement.code);
  if (code && db.get('SELECT id FROM transactions WHERE code = ? AND kind = ?', code, kind)) return null;

  const partyId = party && saveParty(db, party);
  const rule = party && partyId !== null ? automaticLabel(db, party, partyId, direction, !imported) : null;
  const own = rule?.type === 'own' || (party?.key.startsWith('phone:') && getSettings(db).ownPhones.includes(party.key.slice('phone:'.length)));
  const id = db.run(
    `INSERT INTO transactions (code, kind, direction, amount, fee, occurred_at, party_id, purpose_id, own, imported, bank)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    code, kind, direction, amount, fee, occurredAt, partyId, !own && rule?.type === 'purpose' ? rule.purposeId : null, own ? 1 : 0, imported ? 1 : 0, bank,
  ).lastInsertRowId;
  if (code) joinOwnTransfer(db, code);
  return id;
}

/** Adds a transfer the first time it is reported. Later reports complete it, and one from each side makes it the user's own. */
function addPesalink(db: Db, bank: Bank, movement: Movement, account: string, imported: boolean): { added: number | null; changed: number[] } {
  const { direction, amount, fee, occurredAt, party } = movement;
  const known = db.get<{ id: number; direction: string; partyId: number | null }>(
    `SELECT t.id, t.direction, t.party_id AS partyId FROM transactions t
     WHERE EXISTS (SELECT 1 FROM pesalink_reports r WHERE r.transaction_id = t.id AND r.amount = ?1 AND r.account = ?2 AND ABS(r.occurred_at - ?3) <= ?4)
       AND NOT EXISTS (SELECT 1 FROM pesalink_reports r WHERE r.transaction_id = t.id AND r.bank = ?5 AND r.direction = ?6)
     ORDER BY ABS(t.occurred_at - ?3) LIMIT 1`,
    amount, account, occurredAt, PESALINK_WINDOW, bank, direction);
  const id = known?.id ?? add(db, bank, movement, imported)!;
  db.run('INSERT INTO pesalink_reports (transaction_id, bank, direction, amount, account, occurred_at) VALUES (?, ?, ?, ?, ?, ?)', id, bank, direction, amount, account, occurredAt);
  if (!known) return { added: id, changed: [] };

  if (known.partyId === null && party) {
    const partyId = saveParty(db, party);
    db.run('UPDATE transactions SET party_id = ? WHERE id = ?', partyId, id);
    const rule = direction === known.direction && !imported ? automaticLabel(db, party, partyId, direction, true) : null;
    if (rule) db.run('UPDATE transactions SET purpose_id = ?, own = ? WHERE id = ? AND purpose_id IS NULL', rule.type === 'purpose' ? rule.purposeId : null, rule.type === 'own' ? 1 : 0, id);
  }
  db.run('UPDATE transactions SET fee = MAX(fee, ?) WHERE id = ?', fee, id);
  if (known.direction !== 'none' && known.direction !== direction) {
    db.run(`UPDATE transactions SET kind = 'transfer', direction = 'none', own = 0, purpose_id = NULL WHERE id = ?`, id);
  }
  return { added: null, changed: [id] };
}

export function fileMovement(db: Db, bank: Bank, movement: Movement, imported: boolean): { added: number | null; changed: number[] } {
  if (movement.pesalinkTo) return addPesalink(db, bank, movement, movement.pesalinkTo, imported);
  const added = add(db, bank, movement, imported);
  const code = movement.code;
  const mpesa = code ? mpesaSide(db, code) : null;
  return { added, changed: mpesa ? [mpesa.id] : [] };
}
