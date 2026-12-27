import { displayName } from '../core/mpesa/party';
import type { Transaction } from '../data/transactions';

const KINDS: Record<Transaction['kind'], string> = {
  send: 'Sent', till: 'Till payment', paybill: 'Paybill', airtime: 'Airtime', receive: 'Received',
  withdrawal: 'Cash withdrawal', deposit: 'Cash deposit', transfer: 'Moved between your accounts',
  card: 'Card payment', bank: 'Bank transfer',
  fuliza: 'Fuliza loan', fuliza_repayment: 'Fuliza repayment', manual: 'Added by you',
};

export const kindName = (transaction: Transaction) => KINDS[transaction.kind];

export function nameOf({ partyKind: kind, partyName: name, partyDetail: detail, partyVia: via, purposeName, kind: type }: Transaction): string {
  return name === null ? purposeName ?? KINDS[type] : displayName({ kind, name, detail, via });
}

/** "Paybill 7000001, through Lipa Na KCB" or "Card payment, reported by LOOP". */
export function howPaid(transaction: Transaction): string {
  const { partyDetail, partyVia, bank } = transaction;
  return kindName(transaction) + (partyDetail ? ` ${partyDetail}` : '') + (partyVia ? `, through ${partyVia}` : '') + (bank ? `, reported by ${bank}` : '');
}

export function purposeText(transaction: Transaction): string {
  if (transaction.reversed) return 'Reversed';
  if (transaction.own) return 'Your own account';
  if (transaction.direction === 'none') return KINDS[transaction.kind];
  return transaction.purposeName ?? 'Needs a label';
}
