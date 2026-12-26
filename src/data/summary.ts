import { monthRange } from '../core/time';
import type { Db } from './db';

export interface PurposeTotal {
  id: number | null;
  /** Null for spending not labelled yet. */
  name: string | null;
  colour: number | null;
  amount: number;
}

export interface MonthSummary {
  income: number;
  spending: number;
  fees: number;
  cashWithdrawn: number;
  /** Cash spending the user has recorded, to compare with what was withdrawn. */
  cashSpent: number;
  /** Largest first. */
  byPurpose: PurposeTotal[];
}

/** Month is 0 to 11. */
export function monthSummary(db: Db, year: number, month: number): MonthSummary {
  const [start, end] = monthRange(year, month);
  const counted = `t.deleted = 0 AND t.reversed = 0 AND t.occurred_at >= ? AND t.occurred_at < ?`;
  const totals = db.get<Omit<MonthSummary, 'byPurpose'>>(
    `SELECT
       COALESCE(SUM(CASE WHEN direction = 'in' AND own = 0 THEN amount END), 0) AS income,
       COALESCE(SUM(CASE WHEN direction = 'out' AND own = 0 THEN amount END), 0) AS spending,
       COALESCE(SUM(fee), 0) AS fees,
       COALESCE(SUM(CASE WHEN kind = 'withdrawal' AND direction = 'none' THEN amount END), 0) AS cashWithdrawn,
       COALESCE(SUM(CASE WHEN direction = 'out' AND own = 0 AND is_cash = 1 THEN amount END), 0) AS cashSpent
     FROM transactions t WHERE ${counted}`,
    start, end,
  )!;
  const byPurpose = db.all<PurposeTotal>(
    `SELECT p.id, p.name, p.colour, SUM(t.amount) AS amount
     FROM transactions t LEFT JOIN purposes p ON p.id = t.purpose_id
     WHERE ${counted} AND t.direction = 'out' AND t.own = 0
     GROUP BY p.id ORDER BY amount DESC`,
    start, end,
  );
  return { ...totals, byPurpose };
}
