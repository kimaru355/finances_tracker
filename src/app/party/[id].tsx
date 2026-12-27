import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { formatKsh } from '../../core/money';
import { type Rule, applyRuleToPast, getPartyRule, setPartyRule } from '../../data/labels';
import type { Flow } from '../../data/purposes';
import { listTransactions, listUnlabelled } from '../../data/transactions';
import { change, useQuery } from '../../platform/database';
import { PurposePicker } from '../../ui/PurposePicker';
import { TransactionRow } from '../../ui/TransactionRow';
import { nameOf } from '../../ui/describe';
import { Button, Chip, Empty, Screen, Section, T } from '../../ui/kit';

export default function Party() {
  const params = useLocalSearchParams<{ id: string; direction?: string }>();
  const partyId = Number(params.id);
  const direction: Flow = params.direction === 'in' ? 'in' : 'out';
  const rule = useQuery((db) => getPartyRule(db, partyId, direction), [partyId, direction]);
  const transactions = useQuery((db) => listTransactions(db, { partyId }).filter((t) => t.direction === direction), [partyId, direction]);
  const unlabelled = useQuery((db) => listUnlabelled(db).filter((t) => t.partyId === partyId && t.direction === direction).length, [partyId, direction]);
  const setRule = (next: Rule) => change((db) => setPartyRule(db, partyId, direction, next));

  const [first] = transactions;
  if (!first) return <Screen><Empty title="Nothing here" detail="There are no transactions with them any more." /></Screen>;
  const total = transactions.filter((t) => !t.reversed).reduce((sum, t) => sum + t.amount, 0);

  return (
    <Screen>
      <Stack.Screen options={{ title: nameOf(first) }} />
      <View>
        <T variant="title">{formatKsh(total)}</T>
        <T muted>
          {direction === 'in' ? 'received' : 'paid'} in {transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'}
          {first.partyDetail ? `, ${first.partyDetail}` : ''}{first.partyVia ? `, through ${first.partyVia}` : ''}
        </T>
      </View>

      <Section title={direction === 'in' ? 'Label new money from them as' : 'Label new payments to them as'}>
        <PurposePicker flow={direction} value={rule?.type === 'purpose' ? rule.purposeId : null} onChange={(purposeId) => setRule({ type: 'purpose', purposeId })} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
          <Chip label="Ask every time" icon="help-circle-outline" selected={rule?.type === 'ask'} onPress={() => setRule({ type: 'ask' })} />
          <Chip label="My own account" icon="swap-horizontal" selected={rule?.type === 'own'} onPress={() => setRule({ type: 'own' })} />
        </View>
        {unlabelled > 0 && rule && rule.type !== 'ask' && (
          <Button
            label={`Also label ${unlabelled} past ${unlabelled === 1 ? 'transaction' : 'transactions'}`}
            kind="plain"
            onPress={() => change((db) => applyRuleToPast(db, partyId, direction))}
          />
        )}
      </Section>

      <Section title="Transactions">
        {transactions.slice(0, 50).map((transaction) => <TransactionRow key={transaction.id} transaction={transaction} showDay />)}
        {transactions.length > 50 && <T variant="small" muted>Showing the latest 50. Search by name in Transactions to see the rest.</T>}
      </Section>
    </Screen>
  );
}
