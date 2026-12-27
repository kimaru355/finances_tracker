import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { monthlyExpected } from '../../core/income';
import { formatAmount, formatKsh } from '../../core/money';
import { addDays, dayOf, monthName, monthOf, monthRange, shiftMonth } from '../../core/time';
import { listBills } from '../../data/bills';
import { listUnread } from '../../data/ingest';
import { savedBetween } from '../../data/savings';
import { getSettings } from '../../data/settings';
import { monthSummary } from '../../data/summary';
import { listTransactions, listUnlabelled } from '../../data/transactions';
import { useQuery } from '../../platform/database';
import { AddButton } from '../../ui/AddButton';
import { Band } from '../../ui/Band';
import { BillRow } from '../../ui/BillRow';
import { Chevron, Empty, Icon, LinkButton, Row, Section, Swatch, T } from '../../ui/kit';
import { Logo } from '../../ui/Logo';
import { fonts, hero, useTheme } from '../../ui/theme';

function MonthStep({ back, disabled, onPress }: { back?: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button" accessibilityLabel={back ? 'Previous month' : 'Next month'} accessibilityState={{ disabled: !!disabled }}
      disabled={disabled} onPress={onPress} hitSlop={6}
      style={{ width: 42, height: 42, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: hero.button, opacity: disabled ? 0.4 : 1 }}>
      <Icon name={back ? 'chevron-back' : 'chevron-forward'} size={20} color={hero.ink} />
    </Pressable>
  );
}

export default function Home() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const [back, setBack] = useState(0);
  const now = Date.now();
  const current = monthOf(now);
  const { year, month } = shiftMonth(current.year, current.month, -back);
  const [start, end] = monthRange(year, month);

  const data = useQuery((db) => ({
    summary: monthSummary(db, year, month),
    settings: getSettings(db),
    newOnes: listUnlabelled(db, { imported: false }).length,
    past: listUnlabelled(db, { imported: true }).length,
    unread: listUnread(db).length,
    bills: listBills(db).filter((bill) => bill.nextDue && bill.nextDue <= addDays(dayOf(now), 7)),
    saved: savedBetween(db, start, end),
    empty: listTransactions(db, { limit: 1 }).length === 0,
  }), [year, month]);
  const { summary, settings } = data;
  const expected = settings.expectedIncome === null ? null : monthlyExpected(settings.expectedIncome, settings.incomePeriod);
  const waiting = data.newOnes + data.past + data.unread > 0;

  return (
    <View style={{ flex: 1 }}>
      {focused && <StatusBar style="light" />}
      <ScrollView contentContainerStyle={{ paddingBottom: 104 }}>
        <View style={{ backgroundColor: hero.ground, paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 24, gap: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Logo height={30} />
              <T variant="heading" colour={hero.ink}>{monthName(year, month, now)}</T>
            </View>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <MonthStep back onPress={() => setBack(back + 1)} />
              <MonthStep disabled={back === 0} onPress={() => setBack(back - 1)} />
            </View>
          </View>
          <View>
            <T
              colour={hero.ink} numberOfLines={1} adjustsFontSizeToFit
              style={{ fontFamily: fonts.display, fontSize: 46, lineHeight: 54, fontVariant: ['tabular-nums'] }}>
              {formatKsh(summary.spending)}
            </T>
            <T colour={hero.muted}>{summary.fees ? `spent, plus ${formatKsh(summary.fees)} in fees` : 'spent'}</T>
          </View>
          <Band totals={summary.byPurpose} spending={summary.spending} />
        </View>

        <View style={{ padding: 20, gap: 26 }}>
          {back === 0 && waiting && (
            <View>
              {data.newOnes > 0 && (
                <Row left={<Icon name="pricetag" size={20} color={theme.accent} />} title={`${data.newOnes} to label`} detail={data.newOnes === 1 ? 'Say what it was for' : 'Say what they were for'} right={<Chevron />} onPress={() => router.push('/label')} />
              )}
              {data.past > 0 && (
                <Row left={<Icon name="time" size={20} color={theme.accent} />} title={`${data.past} past ${data.past === 1 ? 'transaction' : 'transactions'} to label`} detail="Whenever you like" right={<Chevron />} onPress={() => router.push('/label?show=past')} />
              )}
              {data.unread > 0 && (
                <Row left={<Icon name="alert-circle" size={20} color={theme.warning} />} title={`${data.unread} ${data.unread === 1 ? 'message' : 'messages'} to check`} detail={data.unread === 1 ? 'The app could not read it' : 'The app could not read them'} right={<Chevron />} onPress={() => router.push('/unread')} />
              )}
            </View>
          )}

          {data.empty ? (
            <Empty
              title="Nothing recorded yet"
              detail={settings.mode === 'auto' ? 'Your next M-Pesa or bank payment will appear here by itself. You can also add cash spending.' : 'Add what you spend and receive to see where your money goes.'}
            />
          ) : (
            <Section title="Where it went">
              {summary.byPurpose.length === 0 && <T muted>No spending this month.</T>}
              {summary.byPurpose.map((total) => (
                <Row
                  key={total.id ?? 'none'}
                  left={<Swatch colour={total.colour} />}
                  title={total.name ?? 'Not labelled'}
                  value={formatAmount(total.amount)}
                  valueDetail={`${Math.round((total.amount / summary.spending) * 100)}%`}
                  onPress={() => router.push(total.id === null ? '/label' : `/transactions?purpose=${total.id}`)}
                />
              ))}
            </Section>
          )}

          {(summary.income > 0 || expected !== null) && (
            <Section title="Income" action={expected === null ? <LinkButton label="Set expected" onPress={() => router.push('/income')} /> : undefined}>
              <T variant="strong" style={{ fontVariant: ['tabular-nums'] }}>
                {formatKsh(summary.income)}{expected !== null && ` of ${formatKsh(expected)} expected`}
              </T>
              {expected !== null && (
                <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.line, overflow: 'hidden', marginTop: 4 }}>
                  <View style={{ height: 8, borderRadius: 4, width: `${Math.min(100, (summary.income / expected) * 100)}%`, backgroundColor: theme.good }} />
                </View>
              )}
            </Section>
          )}

          {back === 0 && data.bills.length > 0 && (
            <Section title="Bills due" action={<LinkButton label="All bills" onPress={() => router.navigate('/plan')} />}>
              {data.bills.map((bill) => <BillRow key={bill.id} bill={bill} />)}
            </Section>
          )}

          {summary.cashWithdrawn > 0 && (
            <Section title="Cash">
              <T>
                You withdrew {formatKsh(summary.cashWithdrawn)}
                {summary.cashSpent >= summary.cashWithdrawn
                  ? ' and recorded what it went on.'
                  : `. ${formatKsh(summary.cashWithdrawn - summary.cashSpent)} is not recorded as spending yet.`}
              </T>
              {summary.cashSpent < summary.cashWithdrawn && (
                <LinkButton label="Add cash spending" onPress={() => router.push('/transaction/new?cash=1')} />
              )}
            </Section>
          )}

          {data.saved > 0 && (
            <Section title="Saved"><T variant="strong">{formatKsh(data.saved)}</T></Section>
          )}
        </View>
      </ScrollView>
      <AddButton />
    </View>
  );
}
