import { splitVia } from '../core/mpesa/party';
import type { Db } from './db';
import { addPurpose } from './purposes';

/** Append only: each entry upgrades the database by one version. */
export const MIGRATIONS: (string | ((db: Db) => void))[] = [
  `
  CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

  CREATE TABLE purposes (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    flow TEXT NOT NULL CHECK (flow IN ('in', 'out')),
    colour INTEGER,
    archived INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE parties (
    id INTEGER PRIMARY KEY,
    key TEXT NOT NULL UNIQUE,
    kind TEXT NOT NULL,
    name TEXT NOT NULL,
    detail TEXT
  );

  -- What a recipient (out) or sender (in) is remembered as.
  CREATE TABLE rules (
    party_id INTEGER NOT NULL REFERENCES parties(id),
    direction TEXT NOT NULL CHECK (direction IN ('in', 'out')),
    type TEXT NOT NULL CHECK (type IN ('purpose', 'ask', 'own')),
    purpose_id INTEGER REFERENCES purposes(id),
    PRIMARY KEY (party_id, direction)
  );

  CREATE TABLE transactions (
    id INTEGER PRIMARY KEY,
    code TEXT,
    kind TEXT NOT NULL,
    direction TEXT NOT NULL CHECK (direction IN ('in', 'out', 'none')),
    amount INTEGER NOT NULL,
    fee INTEGER NOT NULL DEFAULT 0,
    occurred_at INTEGER NOT NULL,
    party_id INTEGER REFERENCES parties(id),
    who TEXT,
    purpose_id INTEGER REFERENCES purposes(id),
    note TEXT NOT NULL DEFAULT '',
    is_cash INTEGER NOT NULL DEFAULT 0,
    own INTEGER NOT NULL DEFAULT 0,
    reversed INTEGER NOT NULL DEFAULT 0,
    imported INTEGER NOT NULL DEFAULT 0,
    -- Kept when deleted, so the inbox scan does not add it again.
    deleted INTEGER NOT NULL DEFAULT 0
  );
  -- A Fuliza notice repeats the payment's code, so the kind is part of the identity.
  CREATE UNIQUE INDEX transactions_code ON transactions (code, kind);
  CREATE INDEX transactions_time ON transactions (occurred_at);
  CREATE INDEX transactions_party ON transactions (party_id, direction);

  CREATE TABLE reversals (code TEXT PRIMARY KEY, reverses TEXT NOT NULL, occurred_at INTEGER NOT NULL);
  CREATE INDEX reversals_target ON reversals (reverses);

  -- The body is blanked once dealt with; the id keeps it from being listed again.
  CREATE TABLE unread_messages (id TEXT PRIMARY KEY, body TEXT NOT NULL, received_at INTEGER NOT NULL);

  CREATE TABLE bills (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    amount INTEGER NOT NULL,
    recurrence TEXT NOT NULL,
    anchor_day INTEGER NOT NULL,
    next_due TEXT
  );
  CREATE TABLE bill_payments (
    id INTEGER PRIMARY KEY,
    bill_id INTEGER NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
    due TEXT NOT NULL,
    paid_at INTEGER NOT NULL
  );

  CREATE TABLE savings_plans (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    amount INTEGER,
    recurrence TEXT,
    anchor_day INTEGER,
    next_due TEXT
  );
  CREATE TABLE savings_entries (
    id INTEGER PRIMARY KEY,
    plan_id INTEGER NOT NULL REFERENCES savings_plans(id) ON DELETE CASCADE,
    amount INTEGER NOT NULL,
    saved_at INTEGER NOT NULL
  );

  INSERT INTO purposes (name, flow, colour) VALUES
    ('Food', 'out', 0), ('Transport', 'out', 1), ('Fuel', 'out', 2), ('Shopping', 'out', 3), ('Other', 'out', 4),
    ('Salary', 'in', 0), ('Business', 'in', 1), ('Gift', 'in', 2), ('Other income', 'in', 3);
  `,
  (db) => {
    db.exec(`
      -- What the app itself uses a purpose for, whatever the user calls it.
      ALTER TABLE purposes ADD COLUMN role TEXT;
      -- The shared paybill or bank a business was paid through. Its name is then the business's own.
      ALTER TABLE parties ADD COLUMN via TEXT;
      -- The bank that reported it, or null for M-Pesa and what the user added.
      ALTER TABLE transactions ADD COLUMN bank TEXT;
      ALTER TABLE unread_messages ADD COLUMN sender TEXT;

      -- Bank messages already dealt with. Not all carry a reference, so their text is recognised by its fingerprint.
      CREATE TABLE bank_messages (id TEXT NOT NULL, received_at INTEGER NOT NULL);
      CREATE INDEX bank_messages_id ON bank_messages (id);

      -- Who was behind an M-Pesa transaction. Kept, because the bank's message can arrive first.
      CREATE TABLE other_sides (
        code TEXT PRIMARY KEY, direction TEXT NOT NULL, key TEXT NOT NULL, kind TEXT NOT NULL,
        name TEXT NOT NULL, detail TEXT, bank_ref TEXT
      );

      -- One PesaLink transfer can be reported by the sending bank, the receiving bank, and twice by PesaLink.
      CREATE TABLE pesalink_reports (
        transaction_id INTEGER NOT NULL REFERENCES transactions(id), bank TEXT NOT NULL,
        direction TEXT NOT NULL, amount INTEGER NOT NULL, account TEXT NOT NULL, occurred_at INTEGER NOT NULL
      );
    `);
    // The next inbox scan starts from when reading began, to pick up the bank messages skipped so far.
    db.run(`DELETE FROM settings WHERE key = 'scannedTo'`);

    const airtime = addPurpose(db, 'Airtime/Bundles', 'out');
    db.run(`UPDATE purposes SET role = 'airtime' WHERE id = ?`, airtime);
    addPurpose(db, 'Family', 'out');
    addPurpose(db, 'Family', 'in');

    db.exec(`UPDATE OR IGNORE parties SET key = REPLACE(key, '&AMP;', '&'), name = REPLACE(name, '&Amp;', '&') WHERE key LIKE '%&AMP;%'`);
    for (const { id, name } of db.all<{ id: number; name: string }>(`SELECT id, name FROM parties WHERE kind IN ('till', 'paybill') AND name LIKE '% via %'`)) {
      const split = splitVia(name);
      if (split.via) db.run('UPDATE parties SET name = ?, via = ? WHERE id = ?', split.name, split.via, id);
    }
  },
];

export function migrate(db: Db): void {
  db.exec('PRAGMA foreign_keys = ON');
  const { user_version: version } = db.get<{ user_version: number }>('PRAGMA user_version')!;
  for (let next = version; next < MIGRATIONS.length; next++) {
    db.transaction(() => {
      const migration = MIGRATIONS[next];
      if (typeof migration === 'string') db.exec(migration);
      else migration(db);
      db.exec(`PRAGMA user_version = ${next + 1}`);
    });
  }
}
