import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { timeAt } from '../../core/time';
import type { Flow } from '../../data/purposes';
import { resolveUnread } from '../../data/ingest';
import { addManual } from '../../data/transactions';
import { change } from '../../platform/database';
import { PurposePicker } from '../../ui/PurposePicker';
import { AmountField, Button, Choices, DateField, Field, Screen, Section, Toggle, readAmount, today } from '../../ui/kit';

export default function NewTransaction() {
  const { cash, unread } = useLocalSearchParams<{ cash?: string; unread?: string }>();
  const [direction, setDirection] = useState<Flow>('out');
  const [amount, setAmount] = useState('');
  const [purposeId, setPurposeId] = useState<number | null>(null);
  const [who, setWho] = useState('');
  const [note, setNote] = useState('');
  const [day, setDay] = useState(today());
  const [isCash, setIsCash] = useState(cash === '1');
  const cents = readAmount(amount);

  const save = () => {
    if (!cents) return;
    change((db) => {
      addManual(db, {
        direction, amount: cents, purposeId, who, note, isCash: direction === 'out' && isCash,
        occurredAt: day === today() ? Date.now() : timeAt(day, 12),
      });
      if (unread) resolveUnread(db, unread);
    });
    router.back();
  };

  return (
    <Screen footer={<Button label="Save" onPress={save} disabled={!cents} />}>
      <Choices<Flow>
        options={[{ value: 'out', label: 'Spent' }, { value: 'in', label: 'Received' }]}
        value={direction}
        onChange={(next) => { setDirection(next); setPurposeId(null); }}
      />
      <AmountField big autoFocus value={amount} onChangeText={setAmount} />
      <Section title={direction === 'out' ? 'What was it for?' : 'Where is it from?'}>
        <PurposePicker flow={direction} value={purposeId} onChange={setPurposeId} />
      </Section>
      {direction === 'out' && <Toggle label="Paid in cash" value={isCash} onChange={setIsCash} />}
      <Field label={direction === 'out' ? 'Paid to (optional)' : 'Received from (optional)'} value={who} onChangeText={setWho} maxLength={60} />
      <DateField label="Date" value={day} onChange={setDay} />
      <Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={200} />
    </Screen>
  );
}
