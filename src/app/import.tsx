import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { type ImportRange, importPast, requestSmsAccess } from '../platform/messages';
import { Button, OptionCard, Screen, T } from '../ui/kit';

export default function ImportPast() {
  const [range, setRange] = useState<ImportRange>('month');
  const [progress, setProgress] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [added, setAdded] = useState(0);

  const run = async () => {
    setResult(null);
    setAdded(0);
    if ((await requestSmsAccess()) !== 'granted') {
      setResult('SMS access is off. Turn it on in the phone’s settings, then try again.');
      return;
    }
    setProgress('Looking for M-Pesa and bank messages');
    try {
      const count = await importPast(range, (done, total) => setProgress(`Read ${done} of ${total} messages`));
      setAdded(count);
      setResult(count ? `Added ${count} ${count === 1 ? 'transaction' : 'transactions'}.` : 'No new transactions found.');
    } catch {
      setResult('The messages could not be read. Try again.');
    } finally {
      setProgress(null);
    }
  };

  return (
    <Screen
      footer={
        <>
          {added > 0 && <Button label="Label them now" onPress={() => router.replace('/label?show=past')} />}
          <Button label={progress ?? 'Import messages'} kind={added > 0 ? 'plain' : 'primary'} disabled={progress !== null} onPress={run} />
        </>
      }>
      <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
        <OptionCard title="This month" detail="From the 1st until you started using the app" selected={range === 'month'} onPress={() => setRange('month')} />
        <OptionCard title="Everything" detail="All M-Pesa and bank messages still on the phone" selected={range === 'all'} onPress={() => setRange('all')} />
      </View>
      <T muted>Transactions already in the app are skipped. New ones wait to be labelled, without notifications.</T>
      {result && <T variant="strong" accessibilityLiveRegion="polite">{result}</T>}
    </Screen>
  );
}
