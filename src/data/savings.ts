import { type Recurrence, nextDue, previousDue } from '../core/schedule';
import { dayOf } from '../core/time';
import type { Db } from './db';

export interface SavingsPlan {
  id: number;
  name: string;
  /** Planned amount each time, when there is one. */
  amount: number | null;
  /** Null when there is no schedule and so no reminder. */
  recurrence: Recurrence | null;
  nextDue: string | null;
  total: number;
}

export interface SavingsPlanInput {
  id?: number;
  name: string;
  amount: number | null;
  recurrence: Recurrence | null;
  nextDue: string | null;
}

export interface SavingsEntry {
  id: number;
  amount: number;
  savedAt: number;
}

type StoredPlan = SavingsPlan & { anchorDay: number | null };

const SELECT = `
  SELECT s.id, s.name, s.amount, s.recurrence, s.anchor_day AS anchorDay, s.next_due AS nextDue,
    (SELECT COALESCE(SUM(amount), 0) FROM savings_entries WHERE plan_id = s.id) AS total
  FROM savings_plans s`;

export const listSavings = (db: Db): SavingsPlan[] => db.all<StoredPlan>(`${SELECT} ORDER BY s.next_due IS NULL, s.next_due, s.name`);
export const getSavingsPlan = (db: Db, id: number) => db.get<StoredPlan>(`${SELECT} WHERE s.id = ?`, id);

export function saveSavingsPlan(db: Db, plan: SavingsPlanInput): number {
  const day = plan.nextDue ? Number(plan.nextDue.slice(8)) : null;
  const old = plan.id === undefined ? null : getSavingsPlan(db, plan.id);
  if (!old) {
    return db.run('INSERT INTO savings_plans (name, amount, recurrence, anchor_day, next_due) VALUES (?, ?, ?, ?, ?)',
      plan.name.trim(), plan.amount, plan.recurrence, day, plan.nextDue).lastInsertRowId;
  }
  const anchor = old.nextDue === plan.nextDue ? old.anchorDay : day;
  db.run('UPDATE savings_plans SET name = ?, amount = ?, recurrence = ?, anchor_day = ?, next_due = ? WHERE id = ?',
    plan.name.trim(), plan.amount, plan.recurrence, anchor, plan.nextDue, old.id);
  return old.id;
}

/** Records money saved. A scheduled plan moves to its next date, once per period; missed periods are not stacked up. */
export function recordSaving(db: Db, planId: number, amount: number, savedAt: number): void {
  db.transaction(() => {
    db.run('INSERT INTO savings_entries (plan_id, amount, saved_at) VALUES (?, ?, ?)', planId, amount, savedAt);
    const plan = getSavingsPlan(db, planId);
    if (!plan?.nextDue || !plan.recurrence) return;

    const anchor = plan.anchorDay ?? Number(plan.nextDue.slice(8));
    const today = dayOf(savedAt);
    const periodStart = previousDue(plan.nextDue, plan.recurrence, anchor);
    if (periodStart && periodStart > today) return;

    let due = nextDue(plan.nextDue, plan.recurrence, anchor);
    while (due && due <= today) due = nextDue(due, plan.recurrence, anchor);
    db.run('UPDATE savings_plans SET next_due = ? WHERE id = ?', due, planId);
  });
}

export function listSavingsEntries(db: Db, planId: number): SavingsEntry[] {
  return db.all('SELECT id, amount, saved_at AS savedAt FROM savings_entries WHERE plan_id = ? ORDER BY saved_at DESC, id DESC', planId);
}

export function deleteSavingsEntry(db: Db, id: number): void {
  db.run('DELETE FROM savings_entries WHERE id = ?', id);
}

export function deleteSavingsPlan(db: Db, id: number): void {
  db.run('DELETE FROM savings_plans WHERE id = ?', id);
}

export function savedBetween(db: Db, from: number, to: number): number {
  return db.get<{ n: number }>('SELECT COALESCE(SUM(amount), 0) AS n FROM savings_entries WHERE saved_at >= ? AND saved_at < ?', from, to)!.n;
}
