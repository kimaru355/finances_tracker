import { DatabaseSync } from 'node:sqlite';
import type { Db, SqlValue } from '../src/data/db';
import { migrate } from '../src/data/schema';

/** The app's real schema and SQL, running on Node's SQLite. */
export function testDb(): Db {
  const db = emptyDb();
  migrate(db);
  return db;
}

export function emptyDb(): Db {
  const raw = new DatabaseSync(':memory:');
  return {
    exec: (sql) => raw.exec(sql),
    run: (sql, ...params: SqlValue[]) => {
      const { lastInsertRowid, changes } = raw.prepare(sql).run(...params);
      return { lastInsertRowId: Number(lastInsertRowid), changes: Number(changes) };
    },
    all: <T>(sql: string, ...params: SqlValue[]) => raw.prepare(sql).all(...params).map((row) => ({ ...row })) as T[],
    get: <T>(sql: string, ...params: SqlValue[]) => {
      const row = raw.prepare(sql).get(...params);
      return (row ? { ...row } : null) as T | null;
    },
    transaction: (work) => {
      raw.exec('BEGIN');
      try {
        const result = work();
        raw.exec('COMMIT');
        return result;
      } catch (error) {
        raw.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

export const at = (iso: string) => Date.parse(`${iso}:00+03:00`);

const stamp = (iso: string) => {
  const [date, time] = iso.split('T');
  const [y, m, d] = date.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return `on ${d}/${m}/${y - 2000} at ${h % 12 || 12}:${String(min).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
};

let next = 0;
export const code = () => `TL${String(++next).padStart(8, '0')}`;

/** Builders for realistic messages with invented people and businesses. */
export const sms = {
  send: (id: string, amount: number, when: string, who = 'JANE WANJIKU 0712000001', fee = 7) => ({
    body: `${id} Confirmed. Ksh${amount}.00 sent to ${who} ${stamp(when)}. New M-PESA balance is Ksh900.00. Transaction cost, Ksh${fee}.00.`,
    receivedAt: at(when),
  }),
  till: (id: string, amount: number, when: string, who = 'MAMA NJERI GROCERIES') => ({
    body: `${id} Confirmed. Ksh${amount}.00 paid to ${who}. ${stamp(when)}.New M-PESA balance is Ksh900.00. Transaction cost, Ksh0.00.`,
    receivedAt: at(when),
  }),
  receive: (id: string, amount: number, when: string, who = 'PETER OTIENO 0722000002') => ({
    body: `${id} Confirmed.You have received Ksh${amount}.00 from ${who} ${stamp(when)}  New M-PESA balance is Ksh900.00.`,
    receivedAt: at(when),
  }),
  withdraw: (id: string, amount: number, when: string) => ({
    body: `${id} Confirmed.${stamp(when)}Withdraw Ksh${amount}.00 from 123456 - KAMAU PHONES New M-PESA balance is Ksh900.00. Transaction cost, Ksh29.00.`,
    receivedAt: at(when),
  }),
  fuliza: (id: string, amount: number, when: string) => ({
    body: `${id} Confirmed. Fuliza M-PESA amount is Ksh ${amount}.00. Access Fee charged Ksh 3.00. Total Fuliza M-PESA outstanding amount is Ksh ${amount + 3}.00 due on 19/01/27.`,
    receivedAt: at(when),
  }),
  reversal: (id: string, target: string, when: string) => ({
    body: `${id} Confirmed. Reversal of transaction ${target} has been successfully reversed  ${stamp(when)} and Ksh1.00 is credited to your M-PESA account.`,
    receivedAt: at(when),
  }),
  unknown: (id: string, when: string) => ({
    body: `${id} Confirmed. Ksh700.00 moved in a layout nobody has seen.`,
    receivedAt: at(when),
  }),
};
