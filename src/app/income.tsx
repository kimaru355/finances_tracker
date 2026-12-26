import { router } from 'expo-router';
import { useState } from 'react';
import type { IncomePeriod } from '../core/income';
import { getSettings, saveSettings } from '../data/settings';
import { change, useQuery } from '../platform/database';
import { AmountField, Button, Choices, Screen, T, amountText, readAmount } from '../ui/kit';
import { incomePeriods } from '../ui/options';

export default function ExpectedIncome() {
  const settings = useQuery(getSettings);
  const [amount, setAmount] = useState(amountText(settings.expectedIncome));
  const [period, setPeriod] = useState<IncomePeriod>(settings.incomePeriod);
  const save = (expectedIncome: number | null) => {
    change((db) => saveSettings(db, { expectedIncome, incomePeriod: period }));
    router.back();
  };
  return (
    <Screen
      footer={
        <>
          <Button label="Save" onPress={() => save(readAmount(amount))} disabled={!readAmount(amount)} />
          {settings.expectedIncome !== null && <Button label="Remove expected income" kind="danger" onPress={() => save(null)} />}
        </>
      }>
      <T>Home compares this with what you receive each month.</T>
      <AmountField label="Expected income (KSh)" big value={amount} onChangeText={setAmount} />
      <Choices options={incomePeriods} value={period} onChange={setPeriod} />
    </Screen>
  );
}
