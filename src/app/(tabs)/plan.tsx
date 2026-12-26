import { router } from 'expo-router';
import { formatAmount, formatKsh } from '../../core/money';
import { shortDay } from '../../core/time';
import { listBills } from '../../data/bills';
import { listSavings } from '../../data/savings';
import { useQuery } from '../../platform/database';
import { BillRow } from '../../ui/BillRow';
import { Chevron, LinkButton, Row, Screen, Section, T } from '../../ui/kit';

export default function Plan() {
  const bills = useQuery(listBills);
  const savings = useQuery(listSavings);
  return (
    <Screen>
      <Section title="Bills" action={<LinkButton label="Add bill" onPress={() => router.push('/bill/new')} />}>
        {bills.length === 0 && <T muted>Add rent, tokens or school fees and you’ll be reminded the day before, on the day, and daily until it’s paid.</T>}
        {bills.map((bill) => <BillRow key={bill.id} bill={bill} />)}
      </Section>
      <Section title="Savings" action={<LinkButton label="Add savings" onPress={() => router.push('/saving/new')} />}>
        {savings.length === 0 && <T muted>Keep track of what you put aside, with a reminder on the days you plan to save.</T>}
        {savings.map((plan) => (
          <Row
            key={plan.id}
            title={plan.name}
            detail={plan.nextDue ? `${plan.amount ? `${formatKsh(plan.amount)} next` : 'Next'} on ${shortDay(plan.nextDue, Date.now())}` : 'No schedule'}
            value={formatAmount(plan.total)}
            valueDetail="saved"
            right={<Chevron />}
            onPress={() => router.push(`/saving/${plan.id}`)}
          />
        ))}
      </Section>
    </Screen>
  );
}
