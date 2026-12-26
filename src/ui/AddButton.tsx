import { router } from 'expo-router';
import { Pressable } from 'react-native';
import { Icon, T } from './kit';
import { useTheme } from './theme';

export function AddButton() {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Add a transaction"
      onPress={() => router.push('/transaction/new')}
      style={{
        position: 'absolute', right: 20, bottom: 20, minHeight: 56, paddingHorizontal: 20, borderRadius: 10, elevation: 4,
        flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: theme.accent,
      }}>
      <Icon name="add" size={24} color={theme.onAccent} />
      <T variant="strong" colour={theme.onAccent}>Add</T>
    </Pressable>
  );
}
