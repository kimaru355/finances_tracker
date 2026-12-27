import type { ParsedParty } from '../core/mpesa/types';
import type { Db } from './db';

/** Returns its id. A business the bank has named keeps that name when M-Pesa only gives the shared paybill's. */
export function saveParty(db: Db, party: ParsedParty): number {
  db.run(
    `INSERT INTO parties (key, kind, name, detail, via) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (key) DO UPDATE SET
       name = CASE WHEN via IS NOT NULL AND excluded.via IS NULL THEN name ELSE excluded.name END,
       via = COALESCE(excluded.via, via)`,
    party.key, party.kind, party.name, party.detail, party.via ?? null,
  );
  return db.get<{ id: number }>('SELECT id FROM parties WHERE key = ?', party.key)!.id;
}

/** Gives a shared paybill's account the name of the business behind it. What is remembered for it stays. */
export function nameParty(db: Db, id: number, name: string): void {
  db.run('UPDATE parties SET via = name, name = ? WHERE id = ? AND via IS NULL', name, id);
}
