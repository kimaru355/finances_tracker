import { router } from 'expo-router';
import { formatAmount } from '../core/money';
import { clock, dayOf, shortDay } from '../core/time';
import type { Transaction } from '../data/transactions';
import { nameOf, purposeText } from './describe';
import { Row, Swatch } from './kit';

export function TransactionRow({ transaction, showDay, onPress }: { transaction: Transaction; showDay?: boolean; onPress?: () => void }) {
  const { direction, own, reversed, amount, occurredAt, purposeColour, purposeId } = transaction;
  const counted = direction !== 'none' && !own;
  const purpose = purposeText(transaction);
  const when = showDay ? shortDay(dayOf(occurredAt), Date.now()) : clock(occurredAt);
  return (
    <Row
      left={<Swatch colour={counted && purposeId ? purposeColour : null} />}
      title={nameOf(transaction)}
      detail={transaction.note ? `${purpose}, ${transaction.note}` : purpose}
      value={`${counted && direction === 'in' ? '+' : ''}${formatAmount(amount)}`}
      valueDetail={when}
      struck={reversed}
      onPress={onPress ?? (() => router.push(`/transaction/${transaction.id}`))}
    />
  );
}
