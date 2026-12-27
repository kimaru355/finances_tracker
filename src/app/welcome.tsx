import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { BackHandler, Linking, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BANKS } from '../core/bank/layouts';
import type { IncomePeriod } from '../core/income';
import { type Settings, saveSettings } from '../data/settings';
import { change, db } from '../platform/database';
import { type ImportRange, importPast, requestNotifications, requestSmsAccess, startAuto, startManual } from '../platform/messages';
import { AmountField, Button, Choices, Icon, OptionCard, Screen, T, readAmount } from '../ui/kit';
import { incomePeriods } from '../ui/options';
import { Logo } from '../ui/Logo';
import { hero, useTheme } from '../ui/theme';

type Step = 'mode' | 'access' | 'past' | 'income';
type Past = 'fresh' | ImportRange;

function Point({ icon, text }: { icon: 'phone-portrait-outline' | 'moon-outline' | 'cloud-offline-outline' | 'filter-outline'; text: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 14 }}>
      <Icon name={icon} size={22} color={theme.accent} />
      <T style={{ flex: 1 }}>{text}</T>
    </View>
  );
}

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<Step>('mode');
  const [mode, setMode] = useState<Settings['mode']>('auto');
  const [blocked, setBlocked] = useState(false);
  const [past, setPast] = useState<Past>('fresh');
  const [progress, setProgress] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [income, setIncome] = useState('');
  const [period, setPeriod] = useState<IncomePeriod>('monthly');

  // Back from the SMS explanation returns to the choice. Later steps have already taken effect.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (step !== 'access') return step !== 'mode';
      setStep('mode');
      return true;
    });
    return () => subscription.remove();
  }, [step]);

  const byHand = async () => {
    startManual();
    await requestNotifications();
    setStep('income');
  };

  const allow = async () => {
    const access = await requestSmsAccess();
    if (access !== 'granted') {
      setBlocked(access === 'blocked');
      return;
    }
    await requestNotifications();
    startAuto();
    setStep('past');
  };

  const readPast = async () => {
    if (past === 'fresh') return setStep('income');
    setFailed(false);
    setProgress('Looking for M-Pesa and bank messages');
    try {
      await importPast(past, (done, total) => setProgress(`Read ${done} of ${total} messages`));
      setStep('income');
    } catch {
      setFailed(true);
    } finally {
      setProgress(null);
    }
  };

  const finish = (withIncome: boolean) => {
    const amount = withIncome ? readAmount(income) : null;
    change(() => saveSettings(db, { onboarded: true, expectedIncome: amount, incomePeriod: period }));
    router.replace('/');
  };

  const heading = {
    mode: 'See where your money goes, without typing it in',
    access: 'Reading your M-Pesa and bank messages',
    past: 'What about messages already on this phone?',
    income: 'How much do you expect to receive?',
  }[step];

  return (
    <View style={{ flex: 1 }}>
      <StatusBar style="light" />
      <View style={{ backgroundColor: hero.ground, paddingTop: insets.top + 28, paddingHorizontal: 20, paddingBottom: 28, gap: 20 }}>
        <Logo height={56} />
        <T variant="title" colour={hero.ink} accessibilityRole="header">{heading}</T>
      </View>

      {step === 'mode' && (
        <Screen footer={<Button label="Continue" onPress={() => (mode === 'auto' ? setStep('access') : byHand())} />}>
          <T>Tell the app what a payment was for once. The next time you pay the same person or business, it files itself.</T>
          <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
            <OptionCard title="Record payments automatically" detail="The app reads M-Pesa and bank messages as they arrive" selected={mode === 'auto'} onPress={() => setMode('auto')} />
            <OptionCard title="Enter payments by hand" detail="No access to messages. You can switch later" selected={mode === 'manual'} onPress={() => setMode('manual')} />
          </View>
        </Screen>
      )}

      {step === 'access' && (
        <Screen
          footer={
            <>
              {blocked
                ? <Button label="Open phone settings" onPress={() => Linking.openSettings()} />
                : <Button label="Allow SMS access" onPress={allow} />}
              {blocked && <Button label="I’ve allowed it" kind="plain" onPress={allow} />}
              <Button label="Enter payments by hand instead" kind="plain" onPress={byHand} />
            </>
          }>
          <T>Finance Tracker reads SMS messages from M-PESA and your banks to record what you spend and receive, even when the app is closed or not in use.</T>
          <View style={{ gap: 16 }}>
            <Point icon="filter-outline" text={`Only messages from M-PESA and these senders are read: ${Object.values(BANKS).join(', ')}. All others are skipped.`} />
            <Point icon="phone-portrait-outline" text="Everything is kept on this phone, and nothing is shared or sold." />
            <Point icon="cloud-offline-outline" text="The app has no internet access, so it cannot send your messages anywhere." />
          </View>
          {blocked && <T>Android won’t ask again. Turn on SMS under Permissions in the phone’s settings, then come back.</T>}
        </Screen>
      )}

      {step === 'past' && (
        <Screen
          footer={<Button label={progress ?? (past === 'fresh' ? 'Start fresh' : 'Import messages')} disabled={progress !== null} onPress={readPast} />}>
          <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
            <OptionCard title="Start fresh" detail="Record payments from now on" selected={past === 'fresh'} onPress={() => setPast('fresh')} />
            <OptionCard title="Import this month" detail="See this month’s spending straight away" selected={past === 'month'} onPress={() => setPast('month')} />
            <OptionCard title="Import everything" detail="All M-Pesa and bank messages still on the phone" selected={past === 'all'} onPress={() => setPast('all')} />
          </View>
          <T muted>Imported payments wait in the app to be labelled whenever you like. You won’t get notifications about them, and you can also import later from Settings.</T>
          {failed && <T>The messages could not be read. Try again, or start fresh and import later.</T>}
        </Screen>
      )}

      {step === 'income' && (
        <Screen
          footer={
            <>
              <Button label="Save and finish" onPress={() => finish(true)} disabled={!readAmount(income)} />
              <Button label="Skip" kind="plain" onPress={() => finish(false)} />
            </>
          }>
          <T>Optional. The app compares it with what comes in each month.</T>
          <AmountField label="Expected income (KSh)" big value={income} onChangeText={setIncome} />
          <Choices options={incomePeriods} value={period} onChange={setPeriod} />
        </Screen>
      )}
    </View>
  );
}
