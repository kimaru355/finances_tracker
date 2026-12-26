import { beforeEach, describe, expect, test } from 'vitest';
import type { Db } from '../src/data/db';
import { ingest, listUnread, resolveUnread } from '../src/data/ingest';
import { applyRuleToPast, listLabelledWithPast, labelTransaction, setPartyRule } from '../src/data/labels';
import { addPurpose, listPurposes, suggestedPurposes } from '../src/data/purposes';
import {
  addManual, deleteTransaction, getTransaction, listTransactions, listUnlabelled, updateTransaction,
} from '../src/data/transactions';
import { monthSummary } from '../src/data/summary';
import { code, sms, testDb } from './helpers';

let db: Db;
const purpose = (name: string) => listPurposes(db).find((p) => p.name === name)!.id;
const december = () => monthSummary(db, 2026, 11);
beforeEach(() => { db = testDb(); });

describe('purposes', () => {
  test('starts with the five from the proposal', () => {
    expect(listPurposes(db, 'out').map((p) => p.name)).toEqual(['Food', 'Transport', 'Fuel', 'Shopping', 'Other']);
  });

  test('adding one that exists returns it, whatever the case', () => {
    const salon = addPurpose(db, ' Salon ', 'out');
    expect(addPurpose(db, 'salon', 'out')).toBe(salon);
    expect(listPurposes(db, 'out').filter((p) => p.name === 'Salon')).toHaveLength(1);
  });

  test('suggests the two most used', () => {
    for (let i = 0; i < 3; i++) addManual(db, { direction: 'out', amount: 100, occurredAt: 1, purposeId: purpose('Fuel') });
    addManual(db, { direction: 'out', amount: 100, occurredAt: 1, purposeId: purpose('Shopping') });
    expect(suggestedPurposes(db).map((p) => p.name)).toEqual(['Fuel', 'Shopping']);
  });
});

describe('new messages', () => {
  test('an unknown recipient asks once, then files itself', () => {
    const [first] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    expect(first).toMatchObject({ partyName: 'Jane Wanjiku', amount: 50000, purposeId: null });
    labelTransaction(db, first.id, { purposeId: purpose('Food'), remember: true });

    expect(ingest(db, [sms.send(code(), 300, '2026-12-02T10:00')]).toLabel).toEqual([]);
    expect(listTransactions(db)[0]).toMatchObject({ amount: 30000, purposeName: 'Food' });
  });

  test('labelling only this payment does not teach the recipient', () => {
    const [first] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, first.id, { purposeId: purpose('Food'), remember: false });
    expect(ingest(db, [sms.send(code(), 300, '2026-12-02T10:00')]).toLabel).toHaveLength(1);
  });

  test('a recipient set to ask every time keeps asking', () => {
    const [first] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    setPartyRule(db, first.partyId!, 'out', { type: 'ask' });
    expect(ingest(db, [sms.send(code(), 300, '2026-12-02T10:00')]).toLabel).toHaveLength(1);
  });

  test('paying someone and being paid by them are remembered separately', () => {
    const [paid] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, paid.id, { purposeId: purpose('Food'), remember: true });
    ingest(db, [sms.receive(code(), 100, '2026-12-02T10:00', 'JANE WANJIKU 0712000001')]);
    expect(listTransactions(db)[0]).toMatchObject({ direction: 'in', purposeId: null });
  });

  test('senders wait in the app without a prompt', () => {
    expect(ingest(db, [sms.receive(code(), 100, '2026-12-02T10:00')]).toLabel).toEqual([]);
    expect(listUnlabelled(db)).toHaveLength(1);
  });

  test('the same message twice counts once', () => {
    const message = sms.send(code(), 500, '2026-12-01T10:00');
    ingest(db, [message]);
    expect(ingest(db, [message])).toMatchObject({ added: 0, toLabel: [] });
    expect(listTransactions(db)).toHaveLength(1);
  });

  test('a deleted transaction does not come back', () => {
    const message = sms.send(code(), 500, '2026-12-01T10:00');
    const [added] = ingest(db, [message]).toLabel;
    deleteTransaction(db, added.id);
    ingest(db, [message]);
    expect(listTransactions(db)).toEqual([]);
    expect(december().spending).toBe(0);
  });

  test('a Fuliza notice with the payment’s code is kept, and only its fee counts', () => {
    const id = code();
    ingest(db, [sms.till(id, 400, '2026-12-01T10:00'), sms.fuliza(id, 300, '2026-12-01T10:00')]);
    expect(listTransactions(db)).toHaveLength(2);
    expect(december()).toMatchObject({ spending: 40000, fees: 300, income: 0 });
  });
});

describe('own accounts', () => {
  test('marking a recipient as own removes past and future payments from spending', () => {
    const [first] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, first.id, { own: true, remember: true });
    expect(ingest(db, [sms.send(code(), 300, '2026-12-02T10:00')]).toLabel).toEqual([]);
    expect(december()).toMatchObject({ spending: 0, fees: 1400 });
  });

  test('a label can be changed back from own', () => {
    const [first] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, first.id, { own: true, remember: false });
    labelTransaction(db, first.id, { purposeId: purpose('Food'), remember: false });
    expect(december().spending).toBe(50000);
  });
});

describe('reversals', () => {
  test('cancel the original with its fee', () => {
    const original = code();
    ingest(db, [sms.send(original, 500, '2026-12-01T10:00'), sms.reversal(code(), original, '2026-12-01T11:00')]);
    expect(december()).toMatchObject({ spending: 0, fees: 0 });
    expect(listTransactions(db)[0].reversed).toBe(true);
    expect(listUnlabelled(db)).toEqual([]);
  });

  test('work when the reversal is read first, and then nobody is asked', () => {
    const original = code();
    ingest(db, [sms.reversal(code(), original, '2026-12-01T11:00')]);
    expect(ingest(db, [sms.send(original, 500, '2026-12-01T10:00')]).toLabel).toEqual([]);
    expect(december().spending).toBe(0);
  });

  test('without the original change nothing', () => {
    ingest(db, [sms.reversal(code(), 'TLGONE0000', '2026-12-01T11:00')]);
    expect(december()).toMatchObject({ spending: 0, income: 0 });
    expect(listUnread(db)).toEqual([]);
  });
});

describe('past messages', () => {
  const importThree = () =>
    ingest(db, [
      sms.send(code(), 100, '2026-10-01T10:00'),
      sms.send(code(), 200, '2026-11-01T10:00'),
      sms.till(code(), 300, '2026-11-02T10:00'),
    ], { imported: true });

  test('never prompt, and are not labelled even when the recipient is known', () => {
    const [live] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, live.id, { purposeId: purpose('Food'), remember: true });
    expect(importThree()).toMatchObject({ added: 3, toLabel: [] });
    expect(listUnlabelled(db, { imported: true })).toHaveLength(3);
    expect(listUnlabelled(db, { imported: false })).toHaveLength(0);
  });

  test('can be labelled together with a new payment', () => {
    importThree();
    const [live] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    const { alsoLabelled } = labelTransaction(db, live.id, { purposeId: purpose('Food'), remember: true, includePast: true });
    expect(alsoLabelled).toBe(2);
    expect(listUnlabelled(db)).toHaveLength(1);
  });

  test('labelled recipients can be chosen to label their past transactions', () => {
    const [live] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, live.id, { purposeId: purpose('Food'), remember: true });
    importThree();
    const [match, ...others] = listLabelledWithPast(db);
    expect(others).toEqual([]);
    expect(match).toMatchObject({ partyName: 'Jane Wanjiku', direction: 'out', purposeName: 'Food', count: 2 });
    expect(applyRuleToPast(db, match.partyId, match.direction)).toBe(2);
    expect(listLabelledWithPast(db)).toEqual([]);
  });

  test('applying a saved label leaves records labelled by hand alone', () => {
    importThree();
    const byHand = listUnlabelled(db).find((t) => t.partyName === 'Jane Wanjiku')!;
    labelTransaction(db, byHand.id, { purposeId: purpose('Fuel'), remember: false });
    setPartyRule(db, byHand.partyId!, 'out', { type: 'purpose', purposeId: purpose('Food') });
    applyRuleToPast(db, byHand.partyId!, 'out');
    expect(getTransaction(db, byHand.id)!.purposeName).toBe('Fuel');
  });
});

describe('messages that could not be read', () => {
  test('are listed once and forgotten when dealt with', () => {
    const message = sms.unknown(code(), '2026-12-01T10:00');
    ingest(db, [message]);
    ingest(db, [message]);
    const [unread, ...others] = listUnread(db);
    expect(others).toEqual([]);
    expect(unread.body).toBe(message.body);
    resolveUnread(db, unread.id);
    ingest(db, [message]);
    expect(listUnread(db)).toEqual([]);
    expect(db.get<{ body: string }>('SELECT body FROM unread_messages')!.body).toBe('');
  });

  test('text of messages that were read is not stored', () => {
    ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]);
    expect(db.all('SELECT * FROM unread_messages')).toEqual([]);
  });
});

describe('manual entries and editing', () => {
  test('cash spending counts and reduces the cash left to record', () => {
    ingest(db, [sms.withdraw(code(), 2000, '2026-12-01T10:00')]);
    addManual(db, { direction: 'out', amount: 50000, occurredAt: Date.parse('2026-12-02T10:00+03:00'), purposeId: purpose('Food'), who: 'Market', isCash: true });
    expect(december()).toMatchObject({ spending: 50000, fees: 2900, cashWithdrawn: 200000, cashSpent: 50000 });
    expect(listTransactions(db)[0]).toMatchObject({ partyName: 'Market', isCash: true });
  });

  test('editing one record leaves the saved rule alone', () => {
    const [first] = ingest(db, [sms.send(code(), 500, '2026-12-01T10:00')]).toLabel;
    labelTransaction(db, first.id, { purposeId: purpose('Food'), remember: true });
    updateTransaction(db, first.id, { purposeId: purpose('Fuel'), note: 'Lift to Nakuru' });
    expect(getTransaction(db, first.id)).toMatchObject({ purposeName: 'Fuel', note: 'Lift to Nakuru' });
    ingest(db, [sms.send(code(), 300, '2026-12-02T10:00')]);
    expect(listTransactions(db)[0].purposeName).toBe('Food');
  });

  test('search matches names, notes, purposes and codes', () => {
    const id = code();
    ingest(db, [sms.send(id, 500, '2026-12-01T10:00'), sms.till(code(), 300, '2026-12-02T10:00')]);
    for (const search of ['wanji', id.toLowerCase()]) {
      expect(listTransactions(db, { search }).map((t) => t.partyName)).toEqual(['Jane Wanjiku']);
    }
    expect(listTransactions(db, { search: '100%' })).toEqual([]);
  });
});

describe('month summary', () => {
  test('keeps to the month, in Kenyan time, and splits spending by purpose', () => {
    const messages = [
      sms.till(code(), 100, '2026-11-30T23:59'),
      sms.till(code(), 200, '2026-12-01T00:00'),
      sms.till(code(), 400, '2026-12-31T23:59'),
      sms.till(code(), 800, '2027-01-01T00:00'),
      sms.receive(code(), 5000, '2026-12-05T10:00'),
    ];
    const [first, second] = ingest(db, messages).toLabel;
    labelTransaction(db, second.id, { purposeId: purpose('Food'), remember: false });
    expect(first.amount).toBe(10000);
    expect(december()).toMatchObject({
      income: 500000, spending: 60000,
      byPurpose: [{ name: null, amount: 40000 }, { name: 'Food', amount: 20000 }],
    });
  });
});
