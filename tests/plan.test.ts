import { beforeEach, describe, expect, test } from 'vitest';
import type { Db } from '../src/data/db';
import { deleteBill, listBills, markPaid, saveBill, undoPaid } from '../src/data/bills';
import { plannedReminders } from '../src/data/reminders';
import { deleteSavingsPlan, listSavings, recordSaving, saveSavingsPlan, savedBetween } from '../src/data/savings';
import { getSettings, saveSettings, scanFrom } from '../src/data/settings';
import { testDb } from './helpers';

let db: Db;
beforeEach(() => { db = testDb(); });
const NOW = Date.parse('2026-12-20T12:00:00+03:00');
const rent = { name: 'Rent', amount: 1500000, recurrence: 'monthly' as const, nextDue: '2026-12-31' };

describe('bills', () => {
  test('paying moves to the next due date, and undo brings it back', () => {
    const id = saveBill(db, rent);
    markPaid(db, id, NOW);
    expect(listBills(db)[0]).toMatchObject({ nextDue: '2027-01-31', lastPaidDue: '2026-12-31' });
    markPaid(db, id, NOW);
    expect(listBills(db)[0].nextDue).toBe('2027-02-28');
    undoPaid(db, id);
    undoPaid(db, id);
    expect(listBills(db)[0]).toMatchObject({ nextDue: '2026-12-31', lastPaidDue: null });
  });

  test('a one-off bill is finished once paid', () => {
    const id = saveBill(db, { ...rent, recurrence: 'once' });
    markPaid(db, id, NOW);
    expect(listBills(db)[0].nextDue).toBeNull();
    undoPaid(db, id);
    expect(listBills(db)[0].nextDue).toBe('2026-12-31');
  });

  test('editing the amount keeps payments', () => {
    const id = saveBill(db, rent);
    markPaid(db, id, NOW);
    saveBill(db, { id, ...rent, amount: 1600000, nextDue: '2027-01-31' });
    expect(listBills(db)).toHaveLength(1);
    expect(listBills(db)[0]).toMatchObject({ amount: 1600000, lastPaidDue: '2026-12-31' });
  });
});

describe('savings', () => {
  test('recording moves a scheduled plan on and adds up', () => {
    const id = saveSavingsPlan(db, { name: 'School fees', amount: 500000, recurrence: 'monthly', nextDue: '2026-12-25' });
    recordSaving(db, id, 500000, NOW);
    recordSaving(db, id, 100000, NOW);
    expect(listSavings(db)[0]).toMatchObject({ total: 600000, nextDue: '2027-01-25' });
    expect(savedBetween(db, NOW, NOW + 1)).toBe(600000);
  });

  test('a plan without a schedule never reminds', () => {
    saveSavingsPlan(db, { name: 'Jar', amount: null, recurrence: null, nextDue: null });
    expect(plannedReminders(db, NOW)).toEqual([]);
  });
});

describe('reminders', () => {
  test('stop when the bill is paid or deleted', () => {
    const id = saveBill(db, { ...rent, recurrence: 'once', nextDue: '2026-12-22' });
    expect(plannedReminders(db, NOW)[0]).toMatchObject({ title: 'Rent is due tomorrow', body: 'KSh 15,000' });
    expect(plannedReminders(db, NOW)[1].title).toBe('Rent is due today');
    expect(plannedReminders(db, NOW)[2].title).toBe('Rent is unpaid, due 22 Dec');
    markPaid(db, id, NOW);
    expect(plannedReminders(db, NOW)).toEqual([]);
    undoPaid(db, id);
    deleteBill(db, id);
    expect(plannedReminders(db, NOW)).toEqual([]);
  });

  test('stay under Android’s limit with many bills, nearest first', () => {
    for (let i = 0; i < 60; i++) saveBill(db, { ...rent, name: `Bill ${i}` });
    const reminders = plannedReminders(db, NOW);
    expect(reminders.length).toBeLessThanOrEqual(200);
    expect(reminders.map((r) => r.at)).toEqual(reminders.map((r) => r.at).sort((a, b) => a - b));
  });

  test('cover savings', () => {
    const id = saveSavingsPlan(db, { name: 'School fees', amount: 500000, recurrence: 'weekly', nextDue: '2026-12-21' });
    expect(plannedReminders(db, NOW)[0]).toMatchObject({ title: 'Time to save for School fees', body: 'KSh 5,000' });
    deleteSavingsPlan(db, id);
    expect(plannedReminders(db, NOW)).toEqual([]);
  });
});

test('settings have defaults and survive saving', () => {
  expect(getSettings(db)).toEqual({ onboarded: false, mode: 'auto', readFrom: 0, scannedTo: 0, expectedIncome: null, incomePeriod: 'monthly', ownPhones: [] });
  saveSettings(db, { mode: 'manual', expectedIncome: 8000000 });
  saveSettings(db, { onboarded: true });
  expect(getSettings(db)).toMatchObject({ onboarded: true, mode: 'manual', expectedIncome: 8000000 });
});

describe('where an inbox scan starts', () => {
  const HOUR = 3_600_000;
  test('looks back a day, because Android can hold a message back for hours', () => {
    saveSettings(db, { readFrom: NOW - 100 * HOUR, scannedTo: NOW });
    expect(scanFrom(getSettings(db))).toBe(NOW - 24 * HOUR);
  });
  test('never goes past the moment the user chose to start from', () => {
    saveSettings(db, { readFrom: NOW - HOUR, scannedTo: NOW });
    expect(scanFrom(getSettings(db))).toBe(NOW - HOUR);
  });
});
