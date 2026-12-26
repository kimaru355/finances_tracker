import { BricolageGrotesque_600SemiBold } from '@expo-google-fonts/bricolage-grotesque/600SemiBold';
import { BricolageGrotesque_700Bold } from '@expo-google-fonts/bricolage-grotesque/700Bold';
import { HankenGrotesk_400Regular } from '@expo-google-fonts/hanken-grotesk/400Regular';
import { HankenGrotesk_500Medium } from '@expo-google-fonts/hanken-grotesk/500Medium';
import { HankenGrotesk_600SemiBold } from '@expo-google-fonts/hanken-grotesk/600SemiBold';
import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, SplashScreen, Stack, ThemeProvider, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { dataChanged } from '../platform/database';
import { syncInbox } from '../platform/messages';
import { refreshReminders } from '../platform/reminders';
import { fonts, useTheme } from '../ui/theme';

SplashScreen.preventAutoHideAsync();

export const unstable_settings = { initialRouteName: '(tabs)' };

/** Catches up each time the app comes to the front. */
function useCatchUp() {
  useEffect(() => {
    const catchUp = async () => {
      // The day may have changed while the app was away.
      dataChanged();
      await syncInbox().catch((error) => console.warn('Could not read messages', error));
      await refreshReminders();
    };
    catchUp();
    const subscription = AppState.addEventListener('change', (state) => { if (state === 'active') catchUp(); });
    return () => subscription.remove();
  }, []);
}

/** Opens the screen a tapped reminder points to. */
function useReminderTaps() {
  useEffect(() => {
    const open = (response: Notifications.NotificationResponse | null) => {
      if (response?.notification.request.content.data?.url !== '/plan') return;
      router.navigate('/plan');
      Notifications.clearLastNotificationResponse();
    };
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, []);
}

export default function RootLayout() {
  const theme = useTheme();
  const [loaded, failed] = useFonts({
    BricolageGrotesque_600SemiBold, BricolageGrotesque_700Bold,
    HankenGrotesk_400Regular, HankenGrotesk_500Medium, HankenGrotesk_600SemiBold,
  });
  const ready = loaded || !!failed;
  useEffect(() => { if (ready) SplashScreen.hideAsync(); }, [ready]);
  useCatchUp();
  useReminderTaps();
  if (!ready) return null;

  const base = theme.dark ? DarkTheme : DefaultTheme;
  return (
    <ThemeProvider value={{ ...base, colors: { ...base.colors, background: theme.ground, card: theme.ground, text: theme.ink, primary: theme.accent, border: theme.line } }}>
      <StatusBar style={theme.dark ? 'light' : 'dark'} />
      <Stack
        screenOptions={{
          headerShadowVisible: false,
          headerStyle: { backgroundColor: theme.ground },
          headerTintColor: theme.ink,
          headerTitleStyle: { fontFamily: fonts.heading, fontSize: 20 },
          contentStyle: { backgroundColor: theme.ground },
        }}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="welcome" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="label/index" options={{ title: 'To label' }} />
        <Stack.Screen name="label/[id]" options={{ title: 'Label' }} />
        <Stack.Screen name="label/saved" options={{ title: 'Use saved labels' }} />
        <Stack.Screen name="transaction/new" options={{ title: 'Add' }} />
        <Stack.Screen name="transaction/[id]" options={{ title: 'Transaction' }} />
        <Stack.Screen name="party/index" options={{ title: 'Recipients and senders' }} />
        <Stack.Screen name="party/[id]" options={{ title: '' }} />
        <Stack.Screen name="bill/[id]" options={{ title: 'Bill' }} />
        <Stack.Screen name="saving/[id]" options={{ title: 'Savings' }} />
        <Stack.Screen name="purposes" options={{ title: 'Purposes' }} />
        <Stack.Screen name="unread" options={{ title: 'Messages to check' }} />
        <Stack.Screen name="import" options={{ title: 'Import past messages' }} />
        <Stack.Screen name="income" options={{ title: 'Expected income' }} />
        <Stack.Screen name="privacy" options={{ title: 'Privacy' }} />
      </Stack>
    </ThemeProvider>
  );
}
