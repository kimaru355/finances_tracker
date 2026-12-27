import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, Linking, View } from 'react-native';
import { formatKsh } from '../../core/money';
import { listUnread } from '../../data/ingest';
import { getSettings } from '../../data/settings';
import { useQuery } from '../../platform/database';
import { hasSmsAccess, requestSmsAccess, startAuto, startManual } from '../../platform/messages';
import { Button, Chevron, OptionCard, Row, Screen, Section, T } from '../../ui/kit';
import { useTheme } from '../../ui/theme';

export default function Settings() {
  const theme = useTheme();
  const settings = useQuery(getSettings);
  const unread = useQuery((db) => listUnread(db).length);
  const [access, setAccess] = useState(true);
  const check = useCallback(() => { hasSmsAccess().then(setAccess); }, []);
  useFocusEffect(check);

  const useAuto = async () => {
    const result = await requestSmsAccess();
    if (result === 'granted') {
      setAccess(true);
      if (settings.mode !== 'auto') startAuto();
    } else if (result === 'blocked') {
      Alert.alert('SMS access is off', 'Turn it on in the phone’s settings, under Permissions, then SMS.', [
        { text: 'Not now' },
        { text: 'Open settings', onPress: () => Linking.openSettings() },
      ]);
    }
  };
  const askAuto = () =>
    Alert.alert(
      'Read M-Pesa and bank messages?',
      'Finance Tracker reads SMS from M-PESA and your banks, even when the app is closed, to record your payments. Everything stays on this phone.',
      [{ text: 'Not now' }, { text: 'Continue', onPress: useAuto }],
    );

  return (
    <Screen>
      <Section title="How payments are recorded">
        <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
          <OptionCard title="Automatically" detail="Read M-Pesa and bank messages as they arrive" selected={settings.mode === 'auto'} onPress={() => settings.mode !== 'auto' && askAuto()} />
          <OptionCard title="By hand" detail="Messages are not read" selected={settings.mode === 'manual'} onPress={startManual} />
        </View>
        {settings.mode === 'auto' && !access && (
          <View style={{ marginTop: 8 }}>
            <T colour={theme.warning}>SMS access is off, so new payments are not being recorded.</T>
            <Button label="Allow SMS access" kind="plain" onPress={useAuto} />
          </View>
        )}
      </Section>
      <Section title="Your records">
        <Row title="Purposes" detail="Rename, remove or add your own" right={<Chevron />} onPress={() => router.push('/purposes')} />
        <Row title="Recipients and senders" detail="Change what is remembered for each" right={<Chevron />} onPress={() => router.push('/party')} />
        <Row title="Expected income" detail={settings.expectedIncome === null ? 'Not set' : `${formatKsh(settings.expectedIncome)}, ${settings.incomePeriod}`} right={<Chevron />} onPress={() => router.push('/income')} />
      </Section>
      <Section title="Messages">
        {settings.mode === 'auto' && <Row title="Import past messages" detail="This month, or everything on the phone" right={<Chevron />} onPress={() => router.push('/import')} />}
        <Row title="Messages to check" detail={unread ? `${unread} the app could not read` : 'None'} right={<Chevron />} onPress={() => router.push('/unread')} />
        <Row title="Privacy" detail="What is read and where it is kept" right={<Chevron />} onPress={() => router.push('/privacy')} />
      </Section>
    </Screen>
  );
}
