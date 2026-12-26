import { describe, expect, test } from 'vitest';
import { formatKsh, parseAmount } from '../src/core/money';

describe('parseAmount', () => {
  test.each([
    ['1,234.56', 123456],
    ['500', 50000],
    ['0.5', 50],
    ['.00', 0],
    [' 2 000 ', 200000],
    ['1,050.00.', 105000],
  ])('reads %s as %i cents', (text, cents) => expect(parseAmount(text)).toBe(cents));

  test.each(['', 'abc', '-5', '1.234', '1.2.3'])('rejects %s', (text) =>
    expect(parseAmount(text)).toBeNull());
});

describe('formatKsh', () => {
  test('hides zero cents', () => expect(formatKsh(123400)).toBe('KSh 1,234'));
  test('shows cents when present', () => expect(formatKsh(123456)).toBe('KSh 1,234.56'));
  test('marks negatives', () => expect(formatKsh(-5000)).toBe('−KSh 50'));
});
