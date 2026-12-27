import { beforeEach, describe, expect, test } from 'vitest';
import type { Db } from '../src/data/db';
import { ingest, refile } from '../src/data/ingest';
import { getPartyRule, labelTransaction, setPartyRule } from '../src/data/labels';
import { listPurposes, removePurpose, renamePurpose, suggestedPurposes } from '../src/data/purposes';
import { MIGRATIONS, migrate } from '../src/data/schema';
import { getSettings, scanFrom } from '../src/data/settings';
import { listTransactions } from '../src/data/transactions';
import { at, code, emptyDb, sms, testDb } from './helpers';

let db: Db;
beforeEach(() => { db = testDb(); });
const purpose = (name: string) => listPurposes(db, 'out').find((p) => p.name === name)!.id;
const paid = (name: string, account: string) => ({
  body: `${code()} Confirmed. Ksh20.00 sent to ${name} for account ${account} on 4/12/26 at 3:00 PM. New M-PESA balance is Ksh900.00. Transaction cost, Ksh0.00.`, receivedAt: at('2026-12-04T15:00'),
});
const airtime = (forWho = '') => ({
  body: `${code()} confirmed.You bought Ksh50.00 of airtime ${forWho}on 4/12/26 at 9:04 PM.New M-PESA balance is Ksh44.84. Transaction cost, Ksh0.00.`, receivedAt: at('2026-12-04T21:04'),
});

test('the new labels are there, each with its own colour', () => {
  const out = listPurposes(db, 'out');
  expect(out.map((p) => p.name)).toEqual(['Food', 'Transport', 'Fuel', 'Shopping', 'Other', 'Airtime/Bundles', 'Family']);
  expect(new Set(out.map((p) => p.colour)).size).toBe(7);
  expect(listPurposes(db, 'in').map((p) => p.name)).toContain('Family');
});

describe('Airtime/Bundles', () => {
  test.each([
    ['airtime', airtime()], ['airtime for another line', airtime('for 0712000001 ')],
    ['data bundles', paid('SAFARICOM DATA BUNDLES', 'SAFARICOM DATA BUNDLES')], ['postpaid bundles', paid('SAFARICOM POSTPAID BUNDLES', 'Data Daily')],
    ['offers', paid('Safaricom Offers', 'Tunukiwa')], ['Airtel', paid('AIRTEL KENYA BUNDLES', '0733000001')],
  ])('takes %s without asking', (_, message) => {
    expect(ingest(db, [message]).toLabel).toEqual([]);
    expect(listTransactions(db)[0].purposeName).toBe('Airtime/Bundles');
  });

  test('covers imported messages too, but not home internet or a person', () => {
    ingest(db, [airtime(), paid('SAFARICOM HOME', '100000001'), sms.send(code(), 50, '2026-12-04T10:00', 'BUNDLES OTIENO 0712000001')], { imported: true });
    expect(listTransactions(db).map((t) => t.purposeName)).toEqual(['Airtime/Bundles', null, null]);
  });

  test('gives way to what the user chose for that recipient', () => {
    ingest(db, [paid('Safaricom Offers', 'Tunukiwa')]);
    const [first] = listTransactions(db);
    labelTransaction(db, first.id, { purposeId: purpose('Family'), remember: true });
    ingest(db, [paid('Safaricom Offers', 'Tunukiwa')]);
    expect(listTransactions(db).map((t) => t.purposeName)).toEqual(['Family', 'Family']);
    setPartyRule(db, first.partyId!, 'out', { type: 'ask' });
    expect(ingest(db, [paid('Safaricom Offers', 'Tunukiwa')]).toLabel).toHaveLength(1);
  });

  test('still works after a rename, and asks after it is removed', () => {
    renamePurpose(db, purpose('Airtime/Bundles'), 'Data');
    ingest(db, [airtime()]);
    expect(listTransactions(db)[0].purposeName).toBe('Data');
    removePurpose(db, purpose('Data'));
    expect(ingest(db, [airtime()]).toLabel).toHaveLength(1);
  });

  test('is not offered on notifications, since it files itself', () => {
    ingest(db, [airtime(), airtime(), airtime()]);
    expect(suggestedPurposes(db).map((p) => p.name)).toEqual(['Food', 'Transport']);
  });
});

test('an update keeps the user’s labels and files older airtime', () => {
  const old = emptyDb();
  old.exec(MIGRATIONS[0] as string);
  old.exec(`PRAGMA user_version = 1;
    INSERT INTO purposes (id, name, flow, colour) VALUES (50, 'family', 'out', 5);
    INSERT INTO parties (id, key, kind, name, detail) VALUES
      (1, 'airtime:self', 'airtime', 'Airtime', NULL), (2, 'till:A &AMP; B LTD', 'till', 'A &Amp; B LTD', NULL),
      (3, 'paybill:ACACIA SPA VIA KCB|JANE', 'paybill', 'Acacia Spa Via KCB', 'Jane');
    INSERT INTO settings VALUES ('readFrom', '1000'), ('scannedTo', '900000000');
    INSERT INTO rules VALUES (2, 'out', 'purpose', 50);
    INSERT INTO transactions (id, code, kind, direction, amount, occurred_at, party_id) VALUES
      (1, 'TL90000001', 'airtime', 'out', 5000, 1, 1), (2, 'TL90000002', 'till', 'out', 100, 2, 2), (3, 'TL90000003', 'paybill', 'out', 100, 3, 3);`);
  migrate(old);
  refile(old);
  // Bank messages were not read before, so the next scan goes back to when reading began.
  expect(scanFrom(getSettings(old))).toBe(1000);
  expect(listPurposes(old, 'out').filter((p) => /family/i.test(p.name))).toEqual([{ id: 50, name: 'family', flow: 'out', colour: 5 }]);
  expect(listTransactions(old).map((t) => [t.partyName, t.partyVia, t.purposeName])).toEqual([
    ['Acacia Spa', 'KCB', null], ['A & B LTD', null, null], ['Airtime', null, 'Airtime/Bundles'],
  ]);
  ingest(old, [sms.till(code(), 100, '2026-12-04T10:00', 'A &amp; B LTD')]);
  expect(listTransactions(old)[0].purposeName).toBe('family');
  expect(getPartyRule(old, 2, 'out')).toEqual({ type: 'purpose', purposeId: 50 });
});
