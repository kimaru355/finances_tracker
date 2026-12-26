import { beforeEach, describe, expect, test } from 'vitest';
import type { Db } from '../src/data/db';
import { ingest } from '../src/data/ingest';
import { countPastUnlabelled, getPartyRule, labelTransaction, listParties, setPartyRule } from '../src/data/labels';
import { listPurposes, removePurpose, renamePurpose } from '../src/data/purposes';
import { listTransactions, updateTransaction } from '../src/data/transactions';
import { monthSummary } from '../src/data/summary';
import { code, sms, testDb } from './helpers';

let db: Db;
beforeEach(() => { db = testDb(); });
const purpose = (name: string) => listPurposes(db).find((p) => p.name === name)!.id;

describe('editing purposes', () => {
  test('a rename shows on existing records, and a taken name is refused', () => {
    const [paid] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, paid.id, { purposeId: purpose('Food'), remember: true });
    expect(renamePurpose(db, purpose('Food'), 'fuel')).toBe(false);
    expect(renamePurpose(db, purpose('Food'), 'Groceries')).toBe(true);
    expect(listTransactions(db)[0].purposeName).toBe('Groceries');
  });

  test('changing only the capitals of a name is allowed', () => {
    expect(renamePurpose(db, purpose('Food'), 'FOOD')).toBe(true);
  });

  test('removing one keeps old labels but asks about its recipients again', () => {
    const [paid] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, paid.id, { purposeId: purpose('Food'), remember: true });
    removePurpose(db, purpose('Food'));
    expect(listPurposes(db, 'out').map((p) => p.name)).not.toContain('Food');
    expect(listTransactions(db)[0].purposeName).toBe('Food');
    expect(ingest(db, [sms.send(code(), 300, '2026-12-02T10:00')]).toLabel).toHaveLength(1);
  });
});

describe('recipients and senders', () => {
  test('are listed once per direction with what is remembered', () => {
    ingest(db, [
      sms.send(code(), 500, '2026-12-01T10:00'), sms.send(code(), 100, '2026-12-02T10:00'),
      sms.receive(code(), 900, '2026-12-03T10:00', 'JANE WANJIKU 0712000001'),
    ]);
    const parties = listParties(db, 'jane');
    expect(parties.map((p) => [p.direction, p.count, p.total])).toEqual([['in', 1, 90000], ['out', 2, 60000]]);
    expect(listParties(db, '0712000001')).toHaveLength(2);
    expect(listParties(db, 'nobody')).toEqual([]);
  });

  test('no longer being an own account clears it both ways', () => {
    const [paid] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    setPartyRule(db, paid.partyId!, 'out', { type: 'own' });
    expect(getPartyRule(db, paid.partyId!, 'in')).toEqual({ type: 'own' });
    setPartyRule(db, paid.partyId!, 'out', { type: 'purpose', purposeId: purpose('Food') });
    expect(getPartyRule(db, paid.partyId!, 'in')).toBeNull();
  });

  test('counts past transactions a label could also cover', () => {
    ingest(db, [sms.send(code(), 1, '2026-10-01T10:00'), sms.send(code(), 2, '2026-10-02T10:00')], { imported: true });
    const [paid] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    expect(countPastUnlabelled(db, paid.partyId!, 'out', paid.id)).toBe(2);
  });
});

test('a withdrawal the user counts as spending leaves the cash line', () => {
  ingest(db, [sms.withdraw(code(), 2000, '2026-12-01T10:00')]);
  updateTransaction(db, listTransactions(db)[0].id, { direction: 'out', purposeId: purpose('Food') });
  expect(monthSummary(db, 2026, 11)).toMatchObject({ spending: 200000, cashWithdrawn: 0 });
});
