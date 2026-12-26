import { Redirect } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { getSettings } from '../../data/settings';
import { useQuery } from '../../platform/database';
import { Icon, type IconName } from '../../ui/kit';
import { fonts, useTheme } from '../../ui/theme';

function icon(name: string) {
  return function TabIcon({ focused, color }: { focused: boolean; color: unknown }) {
    return <Icon name={(focused ? name : `${name}-outline`) as IconName} size={23} color={color as string} />;
  };
}

export default function TabsLayout() {
  const theme = useTheme();
  const { onboarded } = useQuery(getSettings);
  if (!onboarded) return <Redirect href="/welcome" />;
  return (
    <Tabs
      screenOptions={{
        headerShadowVisible: false,
        headerStyle: { backgroundColor: theme.ground },
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 26, color: theme.ink },
        headerTitleAlign: 'left',
        tabBarActiveTintColor: theme.accent,
        tabBarInactiveTintColor: theme.muted,
        tabBarStyle: { backgroundColor: theme.surface, borderTopColor: theme.line },
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: 12 },
        sceneStyle: { backgroundColor: theme.ground },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Home', headerShown: false, tabBarIcon: icon('home') }} />
      <Tabs.Screen name="transactions" options={{ title: 'Transactions', tabBarIcon: icon('list') }} />
      <Tabs.Screen name="plan" options={{ title: 'Plan', tabBarIcon: icon('calendar') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('settings') }} />
    </Tabs>
  );
}
