export type PartyKind = 'person' | 'till' | 'paybill' | 'business' | 'agent' | 'airtime' | 'own' | 'card';

export type TransactionKind =
  | 'send' | 'till' | 'paybill' | 'airtime' | 'receive'
  | 'withdrawal' | 'deposit' | 'transfer' | 'fuliza' | 'fuliza_repayment'
  /** Reported by a bank: a card payment, and any other money in or out of the user's account. */
  | 'card' | 'bank'
  | 'manual';

/** `none` is money that is neither income nor spending, such as a move to savings. */
export type Direction = 'in' | 'out' | 'none';

export interface ParsedParty {
  /** Stable identity used to remember what this recipient or sender is for. */
  key: string;
  kind: PartyKind;
  name: string;
  /** Phone, account, business or agent number, when the message shows one. */
  detail: string | null;
  /** The bank a business was paid through. */
  via?: string;
}

export interface ParsedTransaction {
  code: string;
  kind: TransactionKind;
  direction: Direction;
  amount: number;
  fee: number;
  occurredAt: number;
  balance: number | null;
  party: ParsedParty | null;
}

export type ParseResult =
  | { type: 'transaction'; transaction: ParsedTransaction }
  | { type: 'reversal'; code: string; reverses: string; occurredAt: number }
  /** Not about money moving: offers, failures, balance checks. */
  | { type: 'ignored' }
  /** Looks like a transaction but matches no known layout. */
  | { type: 'unrecognised' };
