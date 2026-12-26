import { describe, expect, test } from 'vitest';
import { nextDue, reminderTimes } from '../src/core/schedule';
import { monthlyExpected } from '../src/core/income';

describe('nextDue', () => {
  test('monthly on the 31st returns to the 31st after February', () => {
    expect(nextDue('2027-01-31', 'monthly', 31)).toBe('2027-02-28');
    expect(nextDue('2027-02-28', 'monthly', 31)).toBe('2027-03-31');
  });
  test('crosses the year', () => expect(nextDue('2026-12-05', 'monthly', 5)).toBe('2027-01-05'));
  test('weekly', () => expect(nextDue('2026-12-28', 'weekly', 28)).toBe('2027-01-04'));
  test('yearly from a leap day', () => {
    expect(nextDue('2028-02-29', 'yearly', 29)).toBe('2029-02-28');
    expect(nextDue('2031-02-28', 'yearly', 29)).toBe('2032-02-29');
  });
  test('once has no next', () => expect(nextDue('2026-12-28', 'once', 28)).toBeNull());
});

describe('reminderTimes', () => {
  const nine = (day: string) => Date.parse(`${day}T09:00:00+03:00`);
  test('the day before, the day, then daily', () => {
    const times = reminderTimes('2026-12-28', Date.parse('2026-12-20T12:00:00+03:00'), { before: 1, after: 2 });
    expect(times).toEqual(['2026-12-27', '2026-12-28', '2026-12-29', '2026-12-30'].map(nine));
  });
  test('an overdue bill is still reminded daily from now', () => {
    const times = reminderTimes('2026-11-01', Date.parse('2026-12-20T12:00:00+03:00'), { before: 1, after: 2 });
    expect(times).toEqual(['2026-12-21', '2026-12-22'].map(nine));
  });
});

test('expected income is compared by month', () => {
  expect(monthlyExpected(100000, 'monthly')).toBe(100000);
  expect(monthlyExpected(12000, 'weekly')).toBe(52000);
  expect(monthlyExpected(12000, 'fortnightly')).toBe(26000);
});
