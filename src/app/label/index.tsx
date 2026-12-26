import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { listLabelledWithPast } from '../../data/labels';
import { listUnlabelled } from '../../data/transactions';
import { useQuery } from '../../platform/database';
import { TransactionRow } from '../../ui/TransactionRow';
import { Chevron, Choices, Empty, Icon, Row } from '../../ui/kit';
import { useTheme } from '../../ui/theme';

export default function ToLabel() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ show?: string }>();
  const newOnes = useQuery((db) => listUnlabelled(db, { imported: false }));
  const past = useQuery((db) => listUnlabelled(db, { imported: true }));
  const matches = useQuery((db) => listLabelledWithPast(db).reduce((sum, party) => sum + party.count, 0));
  const [show, setShow] = useState<'new' | 'past'>(params.show === 'past' || (!newOnes.length && past.length) ? 'past' : 'new');
  const items = show === 'new' ? newOnes : past;

  return (
    <FlatList
      data={items}
      keyExtractor={(item) => String(item.id)}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
      ListHeaderComponent={
        <View style={{ gap: 8, paddingBottom: 8 }}>
          {past.length > 0 && (
            <Choices
              options={[{ value: 'new', label: `New (${newOnes.length})` }, { value: 'past', label: `Past (${past.length})` }]}
              value={show} onChange={setShow}
            />
          )}
          {matches > 0 && (
            <Row
              left={<Icon name="pricetags" size={20} color={theme.accent} />}
              title="Use saved labels"
              detail={`${matches} ${matches === 1 ? 'is' : 'are'} from recipients and senders you’ve already labelled`}
              right={<Chevron />}
              onPress={() => router.push('/label/saved')}
            />
          )}
        </View>
      }
      renderItem={({ item }) => <TransactionRow transaction={item} showDay onPress={() => router.push(`/label/${item.id}`)} />}
      ListEmptyComponent={<Empty title="All labelled" detail="New recipients will show up here when you pay them." />}
    />
  );
}
