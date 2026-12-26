import { router } from 'expo-router';
import { formatAmount } from '../core/money';
import { daysBetween, shortDay } from '../core/time';
import { type Bill, markPaid } from '../data/bills';
import { change } from '../platform/database';
import { refreshReminders } from '../platform/reminders';
import { Icon, LinkButton, Row, today } from './kit';
import { useTheme } from './theme';

function dueText(due: string): string {
  const days = daysBetween(today(), due);
  if (days === 0) return 'Unpaid, due today';
  if (days === 1) return 'Unpaid, due tomorrow';
  if (days < 0) return `Overdue since ${shortDay(due, Date.now())}`;
  return `Unpaid, due ${shortDay(due, Date.now())}`;
}

export function BillRow({ bill }: { bill: Bill }) {
  const theme = useTheme();
  const overdue = !!bill.nextDue && bill.nextDue < today();
  const pay = () => {
    change((db) => markPaid(db, bill.id, Date.now()));
    refreshReminders();
  };
  return (
    <Row
      left={<Icon name={bill.nextDue ? (overdue ? 'alert-circle' : 'ellipse-outline') : 'checkmark-circle'} size={22} color={overdue ? theme.warning : bill.nextDue ? theme.muted : theme.good} />}
      title={bill.name}
      detail={bill.nextDue ? dueText(bill.nextDue) : 'Paid'}
      value={formatAmount(bill.amount)}
      right={bill.nextDue ? <LinkButton label="Mark paid" onPress={pay} /> : undefined}
      onPress={() => router.push(`/bill/${bill.id}`)}
    />
  );
}
