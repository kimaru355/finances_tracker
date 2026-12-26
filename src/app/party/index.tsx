import { router } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { type PartyListItem, listParties } from '../../data/labels';
import { useQuery } from '../../platform/database';
import { Chevron, Choices, Empty, Field, Row, Swatch } from '../../ui/kit';

function remembered(party: PartyListItem): string {
  if (party.ruleType === 'own') return 'Your own account';
  if (party.ruleType === 'ask') return 'Asks every time';
  return party.purposeName ?? 'Not remembered yet';
}

export default function Parties() {
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState<'out' | 'in'>('out');
  const parties = useQuery((db) => listParties(db, search), [search]).filter((party) => party.direction === direction);
  return (
    <FlatList
      data={parties}
      keyExtractor={(party) => String(party.id)}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      ListHeaderComponent={
        <View style={{ gap: 12, paddingBottom: 8 }}>
          <Choices options={[{ value: 'out', label: 'People you pay' }, { value: 'in', label: 'People who pay you' }]} value={direction} onChange={setDirection} />
          <Field label="Search" placeholder="Name or number" value={search} onChangeText={setSearch} autoCorrect={false} />
        </View>
      }
      renderItem={({ item }) => (
        <Row
          left={<Swatch colour={item.purposeColour} />}
          title={item.name}
          detail={item.detail ? `${remembered(item)}, ${item.detail}` : remembered(item)}
          value={String(item.count)}
          right={<Chevron />}
          accessibilityLabel={`${item.name}, ${remembered(item)}, ${item.count} transactions`}
          onPress={() => router.push(`/party/${item.id}?direction=${item.direction}`)}
        />
      )}
      ListEmptyComponent={<Empty title={search ? 'No matches' : 'No one yet'} detail={search ? 'Try part of the name or number.' : 'They appear here after your first M-Pesa transaction with them.'} />}
    />
  );
}
