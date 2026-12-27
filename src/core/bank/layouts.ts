import type { Direction } from '../mpesa/types';

/** Keep in step with BANKS in MpesaMessages.kt, which decides what is read from the phone. */
export const BANKS = {
  KCB: 'KCB',
  IANDMBANK: 'I&M Bank',
  LOOP: 'LOOP',
  'EQUITY BANK': 'Equity Bank',
  COOPBANK: 'Co-op Bank',
  ACCESSBANK: 'Access Bank',
  NBK: 'NBK',
  SKYLINE: 'Skyline Sacco',
  PESALINK: 'PesaLink',
} as const;

export type Bank = (typeof BANKS)[keyof typeof BANKS];

/**
 * One entry per message layout, tried in order. Bodies arrive with whitespace collapsed.
 *
 * `other-side` layouts say who was behind an M-Pesa transaction, found by its code.
 * `card` and `bank` layouts are money moving in the user's own bank account.
 *
 * Named groups: amount, currency (when not always shillings), fee, code (the M-Pesa code, or else the
 * bank's own), bankRef, name, detail, phone, and pesalinkTo (the account a PesaLink transfer goes to).
 */
export interface BankLayout {
  banks: readonly Bank[];
  type: 'other-side' | 'card' | 'bank';
  direction: Exclude<Direction, 'none'>;
  pattern: RegExp;
}

const KES = String.raw`(?:KES|KShs?)\.?\s?(?<amount>[\d,]+(?:\.\d{1,2})?)`;
const ANY = String.raw`(?<currency>[A-Z]{3})\.?\s?(?<amount>[\d, ]*\d(?:\.\d{1,2})?)`;
const FEE = String.raw`(?:KES|KShs?)\.?\s?(?<fee>[\d,]+(?:\.\d{1,2})?)`;
const CODE = String.raw`(?<code>[A-Z0-9]{10})\b`;
const DATE = String.raw`\d{1,4}[-/]\d{1,2}[-/]\d{2,4}`;
const MPESA = 'M-?PESA';
const layout = (...parts: string[]) => new RegExp(`^${parts.join('')}`, 'i');

export const BANK_LAYOUTS: BankLayout[] = [
  // Who was paid through the bank's paybill.
  { banks: ['KCB'], type: 'other-side', direction: 'out', pattern: layout(KES, String.raw` sent to KCB account (?<name>.+?) (?<detail>[\d*]{4,}) has been received on .*?${MPESA} Ref `, CODE) },
  { banks: ['KCB'], type: 'other-side', direction: 'out', pattern: layout('(?:Confirmed )?', KES, String.raw` received in a/c (?<name>.+?) (?<detail>[\d*]{4,}) on .*?${MPESA} Ref `, CODE) },
  { banks: ['KCB'], type: 'other-side', direction: 'out', pattern: layout(String.raw`Confirmed\. Your ${MPESA} transaction `, CODE, ' of ', KES, String.raw` to (?<name>.+?) for account (?<detail>.+?) on ${DATE}`) },
  { banks: ['KCB', 'I&M Bank'], type: 'other-side', direction: 'out', pattern: layout(KES, String.raw` paid to (?<name>.+?) \(Acc (?<detail>[^)]+)\) on .*?Ref: `, CODE) },
  { banks: ['Equity Bank'], type: 'other-side', direction: 'out', pattern: layout(String.raw`Confirmed, Bill payment to (?<name>.+?) of `, KES, String.raw` for account (?<detail>.+?) and Ref\. `, CODE) },
  { banks: ['Equity Bank'], type: 'other-side', direction: 'out', pattern: layout(String.raw`Confirmed\. Payment of `, KES, String.raw` to (?<name>.+?) Till No\. (?<detail>\S+) has been received\. Ref\. `, CODE) },
  { banks: ['Access Bank'], type: 'other-side', direction: 'out', pattern: layout('Your Transaction ', CODE, ' of ', KES, String.raw` to (?<name>.+?) for account (?<detail>\S+) on `) },
  { banks: ['NBK'], type: 'other-side', direction: 'out', pattern: layout('Dear .+?, Your transaction of ', KES, String.raw` to (?<name>.+?) Account (?<detail>[\d*]+) has been received with ${MPESA} Ref Number `, CODE) },
  { banks: ['Co-op Bank'], type: 'other-side', direction: 'out', pattern: layout('Dear .+?, you have sent ', KES, String.raw` to (?<name>.+?)(?: for(?: (?<detail>\S+))?| (?<masked>[\d*]{6,}))? on ${DATE} .*?${MPESA} Ref\. `, CODE) },
  { banks: ['Skyline Sacco'], type: 'other-side', direction: 'out', pattern: layout(String.raw`Dear Customer, ?Payment Received by (?<name>.+?) of `, KES, String.raw` for A/C (?<detail>\S+) and Ref: `, CODE) },

  // Who sent money from their bank to the user's M-Pesa.
  { banks: ['I&M Bank'], type: 'other-side', direction: 'in', pattern: layout('You have received ', KES, String.raw` from (?<name>.+?)(?: - KES ACC)?\. Transaction Ref ID: \w+\. ${MPESA} Ref ID: `, CODE) },
  { banks: ['KCB'], type: 'other-side', direction: 'in', pattern: layout('You have received ', KES, String.raw` from (?<name>.+?)\. ${MPESA} Ref `, CODE, String.raw`(?:\. Transaction Ref No (?<bankRef>\w+))?`) },
  { banks: ['Equity Bank'], type: 'other-side', direction: 'in', pattern: layout('(?<name>.+?) has sent ', KES, String.raw` to your ${MPESA}\. The ${MPESA} receipt number is `, CODE) },

  // The user's own account to an M-Pesa line. When that line is theirs, M-Pesa reports the same code.
  { banks: ['I&M Bank'], type: 'bank', direction: 'out', pattern: layout(`Bank to ${MPESA} transfer of `, KES, String.raw` to (?<phone>\d+) - (?<name>.+?) successfully processed\. .*?${MPESA} Ref ID: `, CODE) },
  { banks: ['LOOP'], type: 'bank', direction: 'out', pattern: layout(`.+?, your ${MPESA} transfer of `, KES, String.raw` to (?<phone>\d+) has been successfully processed\. Fee charged is `, FEE, `.*?${MPESA} Ref `, CODE) },
  { banks: ['KCB'], type: 'bank', direction: 'out', pattern: layout(CODE, String.raw` completed\. ?`, KES, String.raw` sent to ${MPESA} (?<phone>\d+) on .*?Transaction cost `, FEE) },
  { banks: ['KCB'], type: 'bank', direction: 'out', pattern: layout(String.raw`\w+ SEND TO ${MPESA} request of `, KES, String.raw` from KCB A/C .*?${MPESA} REF: `, CODE, String.raw`\. Transaction cost `, FEE) },

  // M-Pesa to the user's own account.
  { banks: ['LOOP'], type: 'bank', direction: 'in', pattern: layout('You have successfully credited your .*?account with ', KES, String.raw` via ${MPESA} from (?<phone>\d+) on .*?Fee charged is `, FEE, `.*?${MPESA} Ref `, CODE) },
  { banks: ['LOOP'], type: 'bank', direction: 'in', pattern: layout(KES, String.raw` received from ${MPESA} on .*?${MPESA} Ref `, CODE) },

  // PesaLink, which both banks and PesaLink itself report.
  { banks: ['KCB'], type: 'bank', direction: 'out', pattern: layout(KES, String.raw` SEND TO PESALINK from \S+ to (?:- )?(?<name>.+?) (?<pesalinkTo>[\d*]+) on .*?Cost `, FEE) },
  { banks: ['KCB'], type: 'bank', direction: 'out', pattern: layout(String.raw`\w+ Completed\. Your SEND TO PESALINK request of `, KES, String.raw` from \S+ to (?<pesalinkTo>[\d*]+) - (?<name>.+?) at ${DATE} .*?processed successfully\. Transaction cost `, FEE) },
  { banks: ['I&M Bank'], type: 'bank', direction: 'in', pattern: layout('Dear Customer, ?You have received ', KES, String.raw` via PesaLink into Acc (?<pesalinkTo>[\d*]+)`) },
  { banks: ['PesaLink'], type: 'bank', direction: 'out', pattern: layout(KES, String.raw` sent to (?<name>.+?) A/C (?<pesalinkTo>[\d*]+)`) },
  { banks: ['PesaLink'], type: 'bank', direction: 'in', pattern: layout(KES, String.raw` received from (?<name>.+?) into A/C (?<pesalinkTo>[\d*]+)`) },

  // Other money into the user's own account.
  { banks: ['KCB'], type: 'bank', direction: 'in', pattern: layout(String.raw`\w+ Confirmed! You have received `, KES, String.raw` from (?<name>.+?) - [\d*]+ at ${DATE} .*?via KCB`) },
  { banks: ['KCB'], type: 'bank', direction: 'in', pattern: layout(String.raw`Your KCB account \S+ has been credited with `, KES, String.raw`-(?<name>.+?)\. KCB Channel`) },
  { banks: ['KCB'], type: 'bank', direction: 'in', pattern: layout(String.raw`Dear Customer, your acc \S+ has been credited `, KES, String.raw` (?<name>.+?) at \d{1,2}:\d{2}`) },

  // Cards. A charge for changing currency comes on top of the amount.
  { banks: ['LOOP'], type: 'card', direction: 'out', pattern: layout('.+?, Online transaction of ', ANY, String.raw` has been approved on your card ending \S+ at (?<name>.+?)(?:\. Forex Adjustment, `, FEE, String.raw`)? on ${DATE} `) },
  { banks: ['KCB'], type: 'card', direction: 'out', pattern: layout(ANY, String.raw` transaction made on KCB card ending \S+ at (?<name>.+?) on ${DATE}`) },
  { banks: ['Equity Bank'], type: 'card', direction: 'out', pattern: layout(String.raw`CONFIRMED\. `, ANY, String.raw`, Auth for card \S+ at (?<name>.+?) on ${DATE} `) },
];

/** Text that marks a message as not being about money that has moved. It is dropped, never kept. */
export const NOT_MOVED = [
  /\b(?:OTP|PIN|PUK|password|passcode|(?:activation|verification|security|access|one.?time) code)\b/i,
  /\b(?:declined|failed|unsuccessful|insufficient|not (?:been )?(?:processed|successful))\b/i,
  /\b(?:loan|offer|win|won|prizes?|apply|is due|will be|effective)\b/i,
];

export const MOVED = /\b(?:debited|credited|withdrawn|withdrawal|deposited|received|sent|paid|transferr?ed|purchased?|approved|processed)\b/i;
