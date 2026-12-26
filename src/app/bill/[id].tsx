import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';
import type { Recurrence } from '../../core/schedule';
import { shortDay } from '../../core/time';
import { deleteBill, getBill, saveBill, undoPaid } from '../../data/bills';
import type { Db } from '../../data/db';
import { change, useQuery } from '../../platform/database';
import { refreshReminders } from '../../platform/reminders';
import { AmountField, Button, Choices, DateField, Field, Row, Screen, Section, T, amountText, readAmount, today } from '../../ui/kit';
import { billRepeats } from '../../ui/options';

export default function EditBill() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = params.id === 'new' ? undefined : Number(params.id);
  const bill = useQuery((db) => (id === undefined ? null : getBill(db, id)), [id]);
  const [name, setName] = useState(bill?.name ?? '');
  const [amount, setAmount] = useState(amountText(bill?.amount));
  const [recurrence, setRecurrence] = useState<Recurrence>(bill?.recurrence ?? 'monthly');
  const [due, setDue] = useState(bill ? bill.nextDue : today());
  const cents = readAmount(amount);

  const write = (work: (db: Db) => void) => {
    change(work);
    refreshReminders();
    router.back();
  };
  const confirmDelete = () =>
    Alert.alert(`Delete ${bill!.name}?`, 'Its reminders stop. Payments you’ve recorded stay in Transactions.', [
      { text: 'Keep it' },
      { text: 'Delete', style: 'destructive', onPress: () => write((db) => deleteBill(db, id!)) },
    ]);

  return (
    <Screen
      footer={
        <Button
          label={bill ? 'Save changes' : 'Add bill'}
          disabled={!name.trim() || !cents}
          onPress={() => write((db) => { saveBill(db, { id, name, amount: cents!, recurrence, nextDue: due }); })}
        />
      }>
      <Stack.Screen options={{ title: bill ? 'Bill' : 'Add bill' }} />
      <Field label="Name" placeholder="Rent" value={name} onChangeText={setName} maxLength={40} autoFocus={!bill} />
      <AmountField value={amount} onChangeText={setAmount} />
      <Section title="How often">
        <Choices options={billRepeats} value={recurrence} onChange={setRecurrence} />
      </Section>
      {due ? <DateField label="Next due" value={due} onChange={setDue} /> : <T muted>This bill is paid and doesn’t repeat.</T>}
      {bill?.lastPaidDue && (
        <Row
          title={`Paid for ${shortDay(bill.lastPaidDue, Date.now())}`}
          right={<Button label="Mark unpaid" kind="plain" onPress={() => write((db) => undoPaid(db, bill.id))} />}
        />
      )}
      {bill && <Button label="Delete bill" kind="danger" onPress={confirmDelete} />}
    </Screen>
  );
}
