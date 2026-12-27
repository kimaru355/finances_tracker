import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { formatKsh } from '../../core/money';
import { clock, dayOf, longDay, timeAt } from '../../core/time';
import { getTransaction, updateTransaction } from '../../data/transactions';
import { change, useQuery } from '../../platform/database';
import { remove } from '../../platform/messages';
import { PurposePicker } from '../../ui/PurposePicker';
import { howPaid, nameOf } from '../../ui/describe';
import { AmountField, Button, Chevron, Chip, DateField, Empty, Field, Row, Screen, Section, T, Toggle, amountText, readAmount } from '../../ui/kit';
import { fonts } from '../../ui/theme';

export default function EditTransaction() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const transaction = useQuery((db) => getTransaction(db, id), [id]);
  const [amount, setAmount] = useState(amountText(transaction?.amount));
  const [who, setWho] = useState(transaction?.partyName ?? '');
  const [note, setNote] = useState(transaction?.note ?? '');
  const [day, setDay] = useState(dayOf(transaction?.occurredAt ?? Date.now()));
  const [purposeId, setPurposeId] = useState(transaction?.purposeId ?? null);
  const [own, setOwn] = useState(transaction?.own ?? false);
  const [isCash, setIsCash] = useState(transaction?.isCash ?? false);
  const [spent, setSpent] = useState(transaction?.direction === 'out');

  if (!transaction) return <Screen><Empty title="Not found" detail="This transaction has been deleted." /></Screen>;

  const manual = transaction.kind === 'manual';
  const withdrawal = transaction.kind === 'withdrawal';
  const direction = withdrawal ? (spent ? 'out' : 'none') : transaction.direction;
  const cents = readAmount(amount);

  const save = () => {
    change((db) =>
      updateTransaction(db, id, {
        note: note.trim(),
        purposeId: direction === 'none' || own ? null : purposeId,
        own,
        direction,
        ...(manual && {
          amount: cents!, who: who.trim() || null, isCash,
          occurredAt: day === dayOf(transaction.occurredAt) ? transaction.occurredAt : timeAt(day, 12),
        }),
      }));
    router.back();
  };
  const confirmDelete = () =>
    Alert.alert('Delete this transaction?', 'It will no longer count in your totals. This can’t be undone.', [
      { text: 'Keep it' },
      { text: 'Delete', style: 'destructive', onPress: () => { router.back(); remove(id); } },
    ]);

  return (
    <Screen footer={<Button label="Save changes" onPress={save} disabled={manual && !cents} />}>
      {manual ? (
        <>
          <AmountField big value={amount} onChangeText={setAmount} />
          <Field label={direction === 'in' ? 'Received from (optional)' : 'Paid to (optional)'} value={who} onChangeText={setWho} maxLength={60} />
          <DateField label="Date" value={day} onChange={setDay} />
        </>
      ) : (
        <View>
          <T style={{ fontFamily: fonts.display, fontSize: 36, lineHeight: 44 }}>{formatKsh(transaction.amount)}</T>
          <T variant="strong">{nameOf(transaction)}</T>
          <T variant="small" muted>{howPaid(transaction)}</T>
          <T variant="small" muted>{longDay(dayOf(transaction.occurredAt))} at {clock(transaction.occurredAt)}</T>
          {(transaction.code || transaction.fee > 0) && (
            <T variant="small" muted>
              {[transaction.code && `Code ${transaction.code}`, transaction.fee > 0 && `${transaction.code ? 'fee' : 'Fee'} ${formatKsh(transaction.fee)}`].filter(Boolean).join(', ')}
            </T>
          )}
          {transaction.reversed && <T variant="strong" style={{ marginTop: 8 }}>This was reversed, so it doesn’t count in your totals.</T>}
        </View>
      )}

      {withdrawal && <Toggle label="Count as spending" detail="Off means it’s still your cash, and you record what it goes on" value={spent} onChange={setSpent} />}

      {direction !== 'none' && (
        <Section title={direction === 'in' ? 'Where is it from?' : 'What was it for?'}>
          <PurposePicker flow={direction} value={own ? null : purposeId} onChange={(next) => { setPurposeId(next); setOwn(false); }} />
          {!manual && !withdrawal && (
            <View style={{ flexDirection: 'row', marginTop: 8 }}>
              <Chip label="My own account" icon="swap-horizontal" selected={own} onPress={() => setOwn(!own)} />
            </View>
          )}
        </Section>
      )}

      {manual && direction === 'out' && <Toggle label="Paid in cash" value={isCash} onChange={setIsCash} />}
      <Field label="Note" value={note} onChangeText={setNote} maxLength={200} />

      {transaction.partyId !== null && transaction.direction !== 'none' && !withdrawal && (
        <Row
          title={`What’s remembered for ${nameOf(transaction)}`}
          detail="Changes here only affect this one transaction"
          right={<Chevron />}
          onPress={() => router.push(`/party/${transaction.partyId}?direction=${transaction.direction}`)}
        />
      )}
      <Button label="Delete transaction" kind="danger" onPress={confirmDelete} />
    </Screen>
  );
}
