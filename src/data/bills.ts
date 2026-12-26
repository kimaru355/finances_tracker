import { type Recurrence, nextDue } from '../core/schedule';
import type { Db } from './db';

export interface Bill {
  id: number;
  name: string;
  amount: number;
  recurrence: Recurrence;
  /** The due date still unpaid, or null once a one-off bill is paid. */
  nextDue: string | null;
  lastPaidDue: string | null;
}

export interface BillInput {
  id?: number;
  name: string;
  amount: number;
  recurrence: Recurrence;
  nextDue: string | null;
}

type StoredBill = Bill & { anchorDay: number };

const SELECT = `
  SELECT b.id, b.name, b.amount, b.recurrence, b.anchor_day AS anchorDay, b.next_due AS nextDue,
    (SELECT due FROM bill_payments WHERE bill_id = b.id ORDER BY id DESC LIMIT 1) AS lastPaidDue
  FROM bills b`;

/** Soonest due first, finished ones last. */
export const listBills = (db: Db): Bill[] => db.all<StoredBill>(`${SELECT} ORDER BY b.next_due IS NULL, b.next_due, b.name`);
export const getBill = (db: Db, id: number) => db.get<StoredBill>(`${SELECT} WHERE b.id = ?`, id);

export function saveBill(db: Db, bill: BillInput): number {
  const day = bill.nextDue ? Number(bill.nextDue.slice(8)) : 1;
  const old = bill.id === undefined ? null : getBill(db, bill.id);
  if (!old) {
    return db.run('INSERT INTO bills (name, amount, recurrence, anchor_day, next_due) VALUES (?, ?, ?, ?, ?)',
      bill.name.trim(), bill.amount, bill.recurrence, day, bill.nextDue).lastInsertRowId;
  }
  // An untouched date may be a shortened one (28 February for the 31st), so keep the day first chosen.
  const anchor = old.nextDue === bill.nextDue ? old.anchorDay : day;
  db.run('UPDATE bills SET name = ?, amount = ?, recurrence = ?, anchor_day = ?, next_due = ? WHERE id = ?',
    bill.name.trim(), bill.amount, bill.recurrence, anchor, bill.nextDue, old.id);
  return old.id;
}

export function markPaid(db: Db, id: number, paidAt: number): void {
  db.transaction(() => {
    const bill = getBill(db, id);
    if (!bill?.nextDue) return;
    db.run('INSERT INTO bill_payments (bill_id, due, paid_at) VALUES (?, ?, ?)', id, bill.nextDue, paidAt);
    db.run('UPDATE bills SET next_due = ? WHERE id = ?', nextDue(bill.nextDue, bill.recurrence, bill.anchorDay), id);
  });
}

/** Marks the most recent payment as unpaid again. */
export function undoPaid(db: Db, id: number): void {
  db.transaction(() => {
    const last = db.get<{ id: number; due: string }>('SELECT id, due FROM bill_payments WHERE bill_id = ? ORDER BY id DESC LIMIT 1', id);
    if (!last) return;
    db.run('DELETE FROM bill_payments WHERE id = ?', last.id);
    db.run('UPDATE bills SET next_due = ? WHERE id = ?', last.due, id);
  });
}

export function deleteBill(db: Db, id: number): void {
  db.run('DELETE FROM bills WHERE id = ?', id);
}
