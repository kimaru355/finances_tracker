import type { Transaction } from '../data/transactions';

const KINDS: Record<Transaction['kind'], string> = {
  send: 'Sent', till: 'Till payment', paybill: 'Paybill', airtime: 'Airtime', receive: 'Received',
  withdrawal: 'Cash withdrawal', deposit: 'Cash deposit', transfer: 'Moved between your accounts',
  fuliza: 'Fuliza loan', fuliza_repayment: 'Fuliza repayment', manual: 'Added by you',
};

export const kindName = (transaction: Transaction) => KINDS[transaction.kind];

export const nameOf = (transaction: Transaction) => transaction.partyName ?? transaction.purposeName ?? KINDS[transaction.kind];

export function purposeText(transaction: Transaction): string {
  if (transaction.reversed) return 'Reversed';
  if (transaction.own) return 'Your own account';
  if (transaction.direction === 'none') return KINDS[transaction.kind];
  return transaction.purposeName ?? 'Needs a label';
}
