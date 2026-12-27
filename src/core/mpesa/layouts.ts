import * as party from './party';
import type { Direction, ParsedParty, TransactionKind } from './types';

/**
 * One entry per message layout. When Safaricom changes a message, this is the only file to edit.
 * Bodies arrive with whitespace collapsed and the "CODE Confirmed." start removed.
 * Named groups: amount, date and time are read by the parser; the rest go to `party`.
 */
export interface Layout {
  kind: TransactionKind;
  direction: Direction;
  pattern: RegExp;
  /** Fee, when it is not the usual "Transaction cost". */
  fee?: RegExp;
  party(groups: Record<string, string>): ParsedParty | null;
}

const AMOUNT = String.raw`Ksh\.?\s?(?<amount>[\d,]+(?:\.\d{1,2})?)`;
// Some messages, such as those from Ziidi, leave out the "at".
const WHEN = String.raw`on (?<date>\d{1,2}/\d{1,2}/\d{2,4}) (?:at )?(?<time>\d{1,2}:\d{2}\s?[AP]M)`;
const layout = (...parts: string[]) => new RegExp(`^${parts.join('')}`, 'i');

export const LAYOUTS: Layout[] = [
  {
    kind: 'fuliza', direction: 'none',
    pattern: layout(String.raw`Fuliza M-PESA amount is `, AMOUNT),
    fee: /Access Fee charged Ksh\.?\s?([\d,]+(?:\.\d{1,2})?)/i,
    party: () => null,
  },
  {
    kind: 'fuliza_repayment', direction: 'none',
    pattern: layout(AMOUNT, String.raw` from your M-PESA has been used to (?:fully|partially) pay your outstanding Fuliza`),
    party: () => null,
  },
  {
    kind: 'transfer', direction: 'none',
    pattern: layout(AMOUNT, String.raw` transferr?ed (?:to|from) (?<name>.+?) account `, WHEN),
    party: (g) => party.ownAccount(g.name),
  },
  {
    kind: 'paybill', direction: 'out',
    pattern: layout(AMOUNT, String.raw` sent to (?<name>.+?) for account (?<account>.+?) `, WHEN),
    party: (g) => party.paybill(g.name, g.account),
  },
  {
    kind: 'send', direction: 'out',
    pattern: layout(AMOUNT, String.raw` sent to (?<name>.+?) `, WHEN),
    party: (g) => party.personOrBusiness(g.name),
  },
  {
    kind: 'till', direction: 'out',
    pattern: layout(AMOUNT, String.raw` paid to (?<name>.+?) `, WHEN),
    party: (g) => party.till(g.name),
  },
  {
    kind: 'airtime', direction: 'out',
    pattern: layout('You bought ', AMOUNT, String.raw` of airtime (?:for (?<phone>\+?[\d*]+) )?`, WHEN),
    party: (g) => party.airtime(g.phone ?? null),
  },
  {
    kind: 'receive', direction: 'in',
    pattern: layout('You have received ', AMOUNT, String.raw` from (?<name>.+?) `, WHEN),
    party: (g) => party.personOrBusiness(g.name),
  },
  {
    kind: 'withdrawal', direction: 'none',
    pattern: layout(WHEN, String.raw`\s?Withdraw `, AMOUNT, String.raw` from (?<number>\d+) ?- ?(?<name>.+?)\.? New M-PESA balance`),
    party: (g) => party.agent(g.name, g.number),
  },
  {
    kind: 'deposit', direction: 'none',
    pattern: layout(WHEN, String.raw`\s?Give `, AMOUNT, String.raw` cash to (?<name>.+?)\.? New M-PESA balance`),
    party: (g) => party.agent(g.name, null),
  },
  // Any other wording for moving money to or from these two. Last, and within one sentence, so that a
  // payment is never mistaken for a transfer because of a name or an advert.
  {
    kind: 'transfer', direction: 'none',
    pattern: layout(String.raw`[^.]*?`, AMOUNT, String.raw` [^.]*?\b(?<name>Zi+di+|M-?\s?Shwari)\b(?:[^.]*? `, WHEN, ')?'),
    party: (g) => party.ownAccount(g.name),
  },
];

export const REVERSALS = [
  /^Reversal of transaction (?<reverses>[A-Z0-9]{10}) has been/i,
  /^Transaction (?<reverses>[A-Z0-9]{10}) has been reversed/i,
];

/** Confirmed messages that move no money. */
export const NOT_TRANSACTIONS = [/^Your account balance was/i];
