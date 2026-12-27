import type { Db } from './db';

export type Flow = 'in' | 'out';

export interface Purpose {
  id: number;
  name: string;
  flow: Flow;
  /** Colour slot from 0 to 7, or null for the neutral colour once the slots run out. */
  colour: number | null;
}

const COLOUR_SLOTS = 8;

export function listPurposes(db: Db, flow?: Flow): Purpose[] {
  const columns = 'SELECT id, name, flow, colour FROM purposes WHERE archived = 0';
  return flow ? db.all(`${columns} AND flow = ? ORDER BY id`, flow) : db.all(`${columns} ORDER BY id`);
}

/** Returns the existing purpose when the name is already used for that flow. */
export function addPurpose(db: Db, name: string, flow: Flow): number {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) throw new Error('A purpose needs a name');
  const existing = db.get<{ id: number }>('SELECT id FROM purposes WHERE flow = ? AND name = ? COLLATE NOCASE', flow, clean);
  if (existing) {
    db.run('UPDATE purposes SET archived = 0 WHERE id = ?', existing.id);
    return existing.id;
  }
  const used = new Set(listPurposes(db, flow).map((purpose) => purpose.colour));
  const free = Array.from({ length: COLOUR_SLOTS }, (_, slot) => slot).find((slot) => !used.has(slot)) ?? null;
  return db.run('INSERT INTO purposes (name, flow, colour) VALUES (?, ?, ?)', clean, flow, free).lastInsertRowId;
}

/** False when another purpose already has the name. */
export function renamePurpose(db: Db, id: number, name: string): boolean {
  const clean = name.trim().replace(/\s+/g, ' ');
  if (!clean) return false;
  const clash = db.get(
    'SELECT id FROM purposes WHERE id != ?1 AND name = ?2 COLLATE NOCASE AND flow = (SELECT flow FROM purposes WHERE id = ?1)', id, clean,
  );
  if (clash) return false;
  db.run('UPDATE purposes SET name = ? WHERE id = ?', clean, id);
  return true;
}

/** Records already filed under it keep the name. Recipients remembered with it are asked about again. */
export function removePurpose(db: Db, id: number): void {
  db.transaction(() => {
    db.run('UPDATE purposes SET archived = 1 WHERE id = ?', id);
    db.run('DELETE FROM rules WHERE purpose_id = ?', id);
  });
}

/** The two spending purposes used most, for the notification buttons. Airtime is never asked about. */
export function suggestedPurposes(db: Db): Purpose[] {
  return db.all(`
    SELECT p.id, p.name, p.flow, p.colour FROM purposes p
    LEFT JOIN transactions t ON t.purpose_id = p.id AND t.deleted = 0
    WHERE p.archived = 0 AND p.flow = 'out' AND p.role IS NULL
    GROUP BY p.id ORDER BY COUNT(t.id) DESC, p.id LIMIT 2`);
}
