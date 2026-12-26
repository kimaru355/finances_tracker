import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';
import { formatAmount, formatKsh } from '../../core/money';
import type { Recurrence } from '../../core/schedule';
import { dayOf, longDay } from '../../core/time';
import { deleteSavingsEntry, deleteSavingsPlan, getSavingsPlan, listSavingsEntries, recordSaving, saveSavingsPlan } from '../../data/savings';
import { change, useQuery } from '../../platform/database';
import { refreshReminders } from '../../platform/reminders';
import { AmountField, Button, Choices, DateField, Field, LinkButton, Row, Screen, Section, T, amountText, readAmount, today } from '../../ui/kit';
import { billRepeats } from '../../ui/options';
import { fonts } from '../../ui/theme';

type Repeat = Recurrence | 'none';
const repeats = [{ value: 'none' as Repeat, label: 'No schedule' }, ...billRepeats.filter((option) => option.value !== 'once')];

export default function EditSaving() {
  const params = useLocalSearchParams<{ id: string }>();
  const id = params.id === 'new' ? undefined : Number(params.id);
  const plan = useQuery((db) => (id === undefined ? null : getSavingsPlan(db, id)), [id]);
  const entries = useQuery((db) => (id === undefined ? [] : listSavingsEntries(db, id)), [id]);
  const [saved, setSaved] = useState(amountText(plan?.amount));
  const [name, setName] = useState(plan?.name ?? '');
  const [amount, setAmount] = useState(amountText(plan?.amount));
  const [repeat, setRepeat] = useState<Repeat>(plan?.recurrence ?? 'none');
  const [due, setDue] = useState(plan?.nextDue ?? today());

  const record = () => {
    const next = change((db) => {
      recordSaving(db, id!, readAmount(saved)!, Date.now());
      return getSavingsPlan(db, id!)?.nextDue;
    });
    // Recording may move the plan to its next date.
    if (next) setDue(next);
    refreshReminders();
    setSaved('');
  };
  const save = () => {
    change((db) =>
      saveSavingsPlan(db, {
        id, name, amount: readAmount(amount),
        recurrence: repeat === 'none' ? null : repeat,
        nextDue: repeat === 'none' ? null : due,
      }));
    refreshReminders();
    router.back();
  };
  const confirmDelete = () =>
    Alert.alert(`Delete ${plan!.name}?`, 'This also deletes the savings recorded in it. It can’t be undone.', [
      { text: 'Keep it' },
      { text: 'Delete', style: 'destructive', onPress: () => { change((db) => deleteSavingsPlan(db, id!)); refreshReminders(); router.back(); } },
    ]);
  const confirmEntry = (entryId: number, cents: number) =>
    Alert.alert(`Remove ${formatKsh(cents)}?`, 'It will be taken off the total.', [
      { text: 'Keep it' },
      { text: 'Remove', style: 'destructive', onPress: () => change((db) => deleteSavingsEntry(db, entryId)) },
    ]);

  return (
    <Screen footer={<Button label={plan ? 'Save changes' : 'Add savings'} disabled={!name.trim()} onPress={save} />}>
      <Stack.Screen options={{ title: plan?.name ?? 'Add savings' }} />
      {plan && (
        <View style={{ gap: 12 }}>
          <View>
            <T style={{ fontFamily: fonts.display, fontSize: 36, lineHeight: 44 }}>{formatKsh(plan.total)}</T>
            <T muted>saved so far</T>
          </View>
          <AmountField label="Amount saved now (KSh)" value={saved} onChangeText={setSaved} />
          <Button label="Record savings" onPress={record} disabled={!readAmount(saved)} />
        </View>
      )}
      <Section title={plan ? 'Plan' : undefined}>
        <View style={{ gap: 16 }}>
          <Field label="Saving for" placeholder="School fees" value={name} onChangeText={setName} maxLength={40} autoFocus={!plan} />
          <AmountField label="Amount each time (KSh, optional)" value={amount} onChangeText={setAmount} />
          <Choices options={repeats} value={repeat} onChange={setRepeat} />
          {repeat !== 'none' && <DateField label="Next reminder" value={due} onChange={setDue} />}
        </View>
      </Section>
      {entries.length > 0 && (
        <Section title="Recorded">
          {entries.map((entry) => (
            <Row key={entry.id} title={longDay(dayOf(entry.savedAt))} value={formatAmount(entry.amount)} right={<LinkButton label="Remove" onPress={() => confirmEntry(entry.id, entry.amount)} />} />
          ))}
        </Section>
      )}
      {plan && <Button label="Delete savings" kind="danger" onPress={confirmDelete} />}
    </Screen>
  );
}
