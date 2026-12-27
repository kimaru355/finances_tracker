import type { Direction, PartyKind, TransactionKind } from '../core/mpesa/types';
import type { Db, SqlValue } from './db';

export interface Transaction {
  id: number;
  code: string | null;
  kind: TransactionKind;
  direction: Direction;
  amount: number;
  fee: number;
  occurredAt: number;
  partyId: number | null;
  partyKind: PartyKind | null;
  partyName: string | null;
  partyDetail: string | null;
  /** The shared paybill or bank a business was paid through. */
  partyVia: string | null;
  /** The bank that reported it. Null for M-Pesa and what the user added. */
  bank: string | null;
  purposeId: number | null;
  purposeName: string | null;
  purposeColour: number | null;
  note: string;
  isCash: boolean;
  /** Moved between the user's own accounts. */
  own: boolean;
  reversed: boolean;
  imported: boolean;
}

const SELECT = `
  SELECT t.id, t.code, t.kind, t.direction, t.amount, t.fee, t.occurred_at AS occurredAt,
    t.party_id AS partyId, r.kind AS partyKind, COALESCE(r.name, t.who) AS partyName, r.detail AS partyDetail, r.via AS partyVia, t.bank,
    t.purpose_id AS purposeId, p.name AS purposeName, p.colour AS purposeColour,
    t.note, t.is_cash AS isCash, t.own, t.reversed, t.imported
  FROM transactions t
  LEFT JOIN parties r ON r.id = t.party_id
  LEFT JOIN purposes p ON p.id = t.purpose_id
  WHERE t.deleted = 0`;

/** Waiting for the user to say what it was for. */
export const UNLABELLED = `t.direction != 'none' AND t.own = 0 AND t.reversed = 0 AND t.purpose_id IS NULL AND t.kind != 'manual'`;

type Row = Omit<Transaction, 'isCash' | 'own' | 'reversed' | 'imported'> & Record<'isCash' | 'own' | 'reversed' | 'imported', number>;

function read(db: Db, sql: string, ...params: SqlValue[]): Transaction[] {
  return db.all<Row>(`${SELECT} ${sql}`, ...params).map((row) => ({
    ...row, isCash: !!row.isCash, own: !!row.own, reversed: !!row.reversed, imported: !!row.imported,
  }));
}

export interface TransactionFilter {
  search?: string;
  purposeId?: number;
  partyId?: number;
  from?: number;
  to?: number;
  limit?: number;
}

/** Newest first. */
export function listTransactions(db: Db, filter: TransactionFilter = {}): Transaction[] {
  const where: string[] = [];
  const params: SqlValue[] = [];
  const add = (clause: string, ...values: SqlValue[]) => { where.push(`AND ${clause}`); params.push(...values); };

  const search = filter.search?.trim();
  if (search) {
    const pattern = `%${search.replace(/[\\%_]/g, '\\$&')}%`;
    const columns = ['r.name', 't.who', 'r.detail', 'r.via', 'p.name', 't.note', 't.code'];
    add(`(${columns.map((column) => `${column} LIKE ? ESCAPE '\\'`).join(' OR ')})`, ...columns.map(() => pattern));
  }
  if (filter.purposeId !== undefined) add('t.purpose_id = ?', filter.purposeId);
  if (filter.partyId !== undefined) add('t.party_id = ?', filter.partyId);
  if (filter.from !== undefined) add('t.occurred_at >= ?', filter.from);
  if (filter.to !== undefined) add('t.occurred_at < ?', filter.to);
  return read(db, `${where.join(' ')} ORDER BY t.occurred_at DESC, t.id DESC LIMIT ?`, ...params, filter.limit ?? -1);
}

export function listUnlabelled(db: Db, { imported }: { imported?: boolean } = {}): Transaction[] {
  const past = imported === undefined ? '' : `AND t.imported = ${imported ? 1 : 0}`;
  return read(db, `AND ${UNLABELLED} ${past} ORDER BY t.occurred_at DESC, t.id DESC`);
}

export const getTransaction = (db: Db, id: number): Transaction | null => read(db, 'AND t.id = ?', id)[0] ?? null;

export interface ManualEntry {
  direction: 'in' | 'out';
  amount: number;
  occurredAt: number;
  purposeId?: number | null;
  who?: string;
  note?: string;
  isCash?: boolean;
}

export function addManual(db: Db, entry: ManualEntry): number {
  return db.run(
    `INSERT INTO transactions (kind, direction, amount, occurred_at, who, purpose_id, note, is_cash)
     VALUES ('manual', ?, ?, ?, ?, ?, ?, ?)`,
    entry.direction, entry.amount, entry.occurredAt, entry.who?.trim() || null, entry.purposeId ?? null, entry.note?.trim() ?? '', entry.isCash ? 1 : 0,
  ).lastInsertRowId;
}

export interface TransactionChanges {
  direction?: Direction;
  amount?: number;
  occurredAt?: number;
  who?: string | null;
  purposeId?: number | null;
  note?: string;
  isCash?: boolean;
  own?: boolean;
}

const COLUMNS: Record<keyof TransactionChanges, string> = {
  direction: 'direction', amount: 'amount', occurredAt: 'occurred_at', who: 'who',
  purposeId: 'purpose_id', note: 'note', isCash: 'is_cash', own: 'own',
};

/** Changes one record only. What is remembered for the recipient stays as it was. */
export function updateTransaction(db: Db, id: number, changes: TransactionChanges): void {
  const entries = Object.entries(changes).filter(([, value]) => value !== undefined) as [keyof TransactionChanges, SqlValue | boolean][];
  if (!entries.length) return;
  db.run(
    `UPDATE transactions SET ${entries.map(([key]) => `${COLUMNS[key]} = ?`).join(', ')} WHERE id = ?`,
    ...entries.map(([, value]) => (typeof value === 'boolean' ? Number(value) : value)), id,
  );
}

export function deleteTransaction(db: Db, id: number): void {
  db.run('UPDATE transactions SET deleted = 1 WHERE id = ?', id);
}
