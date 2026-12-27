import { parseAmount } from '../money';
import { decode, kenyanTime } from '../mpesa/parse';
import * as party from '../mpesa/party';
import type { Direction, ParsedParty } from '../mpesa/types';
import { BANKS, BANK_LAYOUTS, type Bank, MOVED, NOT_MOVED } from './layouts';

export type { Bank } from './layouts';

type Flow = Exclude<Direction, 'none'>;

export type BankMessage =
  /** Says who paid, or was paid by, an M-Pesa transaction. */
  | { type: 'other-side'; direction: Flow; code: string; bankRef: string | null; party: ParsedParty }
  /** Money into or out of the user's own bank account. */
  | {
    type: 'movement'; kind: 'card' | 'bank'; direction: Flow; amount: number; fee: number; occurredAt: number;
    /** The M-Pesa code, or the bank's own reference, when there is one. */
    code: string | null;
    party: ParsedParty | null;
    /** End of the account a PesaLink transfer went to. */
    pesalinkTo: string | null;
  }
  | { type: 'ignored' }
  | { type: 'unrecognised' };

/** Null for M-Pesa, and for anyone else. */
export function bankOf(sender: string | null | undefined): Bank | null {
  return BANKS[sender?.trim().toUpperCase() as keyof typeof BANKS] ?? null;
}

const DAY_FIRST = /(\d{1,2}\/\d{1,2}\/\d{2,4}) (?:at )?(\d{1,2}:\d{2})(?::\d{2})?(?: ?([AP]M))?/i;
const YEAR_FIRST = /(\d{4})-(\d{2})-(\d{2}) (\d{2}:\d{2})(?::\d{2})?(?: ?([AP]M))?/i;
const TWO_DAYS = 2 * 86_400_000;

/** The time in the message, unless it is missing or so far off that it must have been misread. */
function timeIn(body: string, receivedAt: number): number {
  const iso = YEAR_FIRST.exec(body);
  const local = iso ? null : DAY_FIRST.exec(body);
  const time = iso ? kenyanTime(`${iso[3]}/${iso[2]}/${iso[1]}`, `${iso[4]} ${iso[5] ?? ''}`)
    : local && kenyanTime(local[1], `${local[2]} ${local[3] ?? ''}`);
  return time !== null && Math.abs(time - receivedAt) < TWO_DAYS ? time : receivedAt;
}

function partyOf(type: 'card' | 'bank', { name, phone }: Record<string, string | undefined>): ParsedParty | null {
  if (type === 'card') return party.shop(name!);
  if (phone) return party.personOrBusiness(`${name ?? 'M-PESA'} ${phone}`);
  return name ? party.personOrBusiness(name) : null;
}

export function parseBank(bank: Bank, message: string, receivedAt: number): BankMessage {
  const body = decode(message);
  for (const { banks, type, direction, pattern } of BANK_LAYOUTS) {
    const groups = banks.includes(bank) ? pattern.exec(body)?.groups as Record<string, string | undefined> | undefined : undefined;
    if (!groups) continue;
    const amount = parseAmount(groups.amount!);
    if (amount === null) continue;
    if (amount === 0) return { type: 'ignored' }; // A shop checking that the card works.
    if (groups.currency && !/^K(?:ES|SH)$/i.test(groups.currency)) return { type: 'unrecognised' };

    const code = groups.code?.toUpperCase() ?? null;
    if (type === 'other-side') {
      const name = groups.name!;
      return {
        type, direction, code: code!, bankRef: groups.bankRef ?? null,
        party: direction === 'in' ? party.personOrBusiness(name) : party.paybill(name, groups.detail ?? groups.masked ?? null),
      };
    }
    return {
      type: 'movement', kind: type, direction, amount, fee: (groups.fee && parseAmount(groups.fee)) || 0,
      occurredAt: timeIn(body, receivedAt), code, party: partyOf(type, groups),
      pesalinkTo: groups.pesalinkTo?.slice(-3) ?? null,
    };
  }
  const moved = /\b[A-Z]{3}s?\.? ?\d/i.test(body) && MOVED.test(body) && !NOT_MOVED.some((pattern) => pattern.test(body));
  return { type: moved ? 'unrecognised' : 'ignored' };
}
