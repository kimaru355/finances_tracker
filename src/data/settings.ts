import type { IncomePeriod } from '../core/income';
import type { Db } from './db';

export interface Settings {
  onboarded: boolean;
  /** Auto reads M-Pesa and bank messages; manual means the user enters everything. */
  mode: 'auto' | 'manual';
  /** When automatic reading began. Earlier messages are only read by an import. */
  readFrom: number;
  /** The newest message an inbox scan has seen. */
  scannedTo: number;
  expectedIncome: number | null;
  incomePeriod: IncomePeriod;
  /** The user's own M-Pesa lines, learnt when a bank transfer to one arrives here. */
  ownPhones: string[];
}

const DEFAULTS: Settings = { onboarded: false, mode: 'auto', readFrom: 0, scannedTo: 0, expectedIncome: null, incomePeriod: 'monthly', ownPhones: [] };

export function getSettings(db: Db): Settings {
  const rows = db.all<{ key: string; value: string }>('SELECT key, value FROM settings');
  return { ...DEFAULTS, ...Object.fromEntries(rows.map((row) => [row.key, JSON.parse(row.value)])) };
}

export function saveSettings(db: Db, changes: Partial<Settings>): void {
  for (const [key, value] of Object.entries(changes)) {
    db.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, JSON.stringify(value));
  }
}

const LOOK_BACK = 24 * 3_600_000;

/**
 * Scans overlap by a day, because Android 17 holds back messages it takes for one-time passwords for
 * three hours, and they then appear with their original time. Messages already filed are skipped.
 */
export const scanFrom = ({ readFrom, scannedTo }: Settings): number => Math.max(readFrom, scannedTo - LOOK_BACK);
