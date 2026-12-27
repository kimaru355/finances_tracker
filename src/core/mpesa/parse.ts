import { parseAmount } from '../money';
import { LAYOUTS, NOT_TRANSACTIONS, REVERSALS } from './layouts';
import { savingsAccount } from './party';
import type { ParseResult } from './types';

const START = /^(?:Congratulations!?\s*)?([A-Z0-9]{10})\s+Confirmed\s*\.?\s*/i;
const COST = /Transaction cost,?\s*Ksh\.?\s?([\d,]*\.?\d+)/i;
const BALANCE = /M-PESA balance is Ksh\.?\s?([\d,]+(?:\.\d{1,2})?)/i;
const ANY_DATE = /on (\d{1,2}\/\d{1,2}\/\d{2,4}) (?:at )?(\d{1,2}:\d{2}\s?[AP]M)/i;

/** One line of text. Some names arrive with "&" written as "&amp;". */
export const decode = (message: string) => message.replace(/&amp;/gi, '&').replace(/&nbsp;/gi, ' ').replace(/\s+/g, ' ').trim();

/** Messages carry Kenyan wall-clock time (UTC+3, no daylight saving). Without AM or PM it is the 24-hour clock. */
export function kenyanTime(date: string, time: string): number | null {
  const [day, month, shortYear] = date.split('/').map(Number);
  const [, hourText, minuteText, half] = /(\d+):(\d+)\s*([AP]M)?/i.exec(time)!;
  const year = shortYear < 100 ? 2000 + shortYear : shortYear;
  const hour = half ? (Number(hourText) % 12) + (half.toUpperCase() === 'PM' ? 12 : 0) : Number(hourText);
  const wall = new Date(Date.UTC(year, month - 1, day, hour, Number(minuteText)));
  if (wall.getUTCDate() !== day || wall.getUTCMonth() !== month - 1) return null;
  return wall.getTime() - 3 * 3_600_000;
}

const amountIn = (pattern: RegExp, body: string) => {
  const match = pattern.exec(body);
  return match ? parseAmount(match[1]) : null;
};

export function parseMpesa(message: string, receivedAt: number): ParseResult {
  const body = decode(message);
  const start = START.exec(body);
  if (!start) {
    const looksConfirmed = /\bconfirmed\b/i.test(body) && /Ksh/i.test(body);
    return { type: looksConfirmed ? 'unrecognised' : 'ignored' };
  }

  const code = start[1].toUpperCase();
  const rest = body.slice(start[0].length);
  if (NOT_TRANSACTIONS.some((pattern) => pattern.test(rest))) return { type: 'ignored' };

  for (const pattern of REVERSALS) {
    const match = pattern.exec(rest);
    if (!match) continue;
    const when = ANY_DATE.exec(rest);
    const occurredAt = (when && kenyanTime(when[1], when[2])) ?? receivedAt;
    return { type: 'reversal', code, reverses: match.groups!.reverses.toUpperCase(), occurredAt };
  }

  for (const layout of LAYOUTS) {
    const match = layout.pattern.exec(rest);
    if (!match) continue;
    const groups = match.groups as Record<string, string>;
    const amount = parseAmount(groups.amount);
    if (amount === null) continue;
    const party = layout.party(groups);
    const savings = party && savingsAccount(party);
    return {
      type: 'transaction',
      transaction: {
        code,
        kind: savings ? 'transfer' : layout.kind,
        direction: savings ? 'none' : layout.direction,
        amount,
        fee: amountIn(layout.fee ?? COST, rest) ?? 0,
        occurredAt: (groups.date && kenyanTime(groups.date, groups.time)) || receivedAt,
        balance: amountIn(BALANCE, rest),
        party: savings ?? party,
      },
    };
  }
  return { type: 'unrecognised' };
}
