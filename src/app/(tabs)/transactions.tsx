import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { FlatList, View } from 'react-native';
import { dayOf, longDay } from '../../core/time';
import { listPurposes } from '../../data/purposes';
import { type Transaction, listTransactions } from '../../data/transactions';
import { useQuery } from '../../platform/database';
import { AddButton } from '../../ui/AddButton';
import { TransactionRow } from '../../ui/TransactionRow';
import { Empty, Field, LinkButton, T } from '../../ui/kit';

type Item = { day: string } | Transaction;

export default function Transactions() {
  const { purpose } = useLocalSearchParams<{ purpose?: string }>();
  const purposeId = purpose ? Number(purpose) : undefined;
  const [search, setSearch] = useState('');
  const purposeName = useQuery((db) => listPurposes(db).find((item) => item.id === purposeId)?.name, [purposeId]);

  const items = useQuery((db) => {
    const rows: Item[] = [];
    let day = '';
    for (const transaction of listTransactions(db, { search, purposeId })) {
      const next = dayOf(transaction.occurredAt);
      if (next !== day) rows.push({ day: (day = next) });
      rows.push(transaction);
    }
    return rows;
  }, [search, purposeId]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingHorizontal: 20, paddingBottom: 8, gap: 8 }}>
        <Field label="Search" placeholder="Name, purpose, note or code" value={search} onChangeText={setSearch} autoCorrect={false} />
        {purposeId !== undefined && (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T muted>Showing {purposeName ?? 'one purpose'}</T>
            <LinkButton label="Show all" onPress={() => router.setParams({ purpose: undefined })} />
          </View>
        )}
      </View>
      <FlatList
        data={items}
        keyExtractor={(item) => ('id' in item ? String(item.id) : item.day)}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 104 }}
        renderItem={({ item }) =>
          'id' in item ? <TransactionRow transaction={item} /> : <T variant="heading" accessibilityRole="header" style={{ marginTop: 18, marginBottom: 2 }}>{longDay(item.day)}</T>
        }
        ListEmptyComponent={
          search || purposeId !== undefined
            ? <Empty title="No matches" detail="Try a shorter name, or show all transactions." />
            : <Empty title="No transactions yet" detail="Payments appear here as they happen, and you can add your own." />
        }
      />
      <AddButton />
    </View>
  );
}
