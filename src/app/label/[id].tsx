import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { formatKsh } from '../../core/money';
import { clock, dayOf, longDay } from '../../core/time';
import { countPastUnlabelled } from '../../data/labels';
import { getTransaction } from '../../data/transactions';
import { useQuery } from '../../platform/database';
import { label } from '../../platform/messages';
import { PurposePicker } from '../../ui/PurposePicker';
import { kindName, nameOf } from '../../ui/describe';
import { Button, Chip, Empty, Screen, Section, T, Toggle } from '../../ui/kit';
import { fonts } from '../../ui/theme';

export default function LabelOne() {
  const id = Number(useLocalSearchParams<{ id: string }>().id);
  const transaction = useQuery((db) => getTransaction(db, id), [id]);
  const past = useQuery((db) => {
    const found = getTransaction(db, id);
    return found?.partyId && found.direction !== 'none' ? countPastUnlabelled(db, found.partyId, found.direction, id) : 0;
  }, [id]);
  const [choice, setChoice] = useState<number | 'own' | null>(transaction?.own ? 'own' : transaction?.purposeId ?? null);
  const [remember, setRemember] = useState(true);
  const [includePast, setIncludePast] = useState(false);

  if (!transaction || transaction.direction === 'none') {
    return <Screen><Empty title="Nothing to label" detail="This transaction was removed, or doesn’t need a label." /></Screen>;
  }
  const incoming = transaction.direction === 'in';
  const name = nameOf(transaction);
  const save = () => {
    if (choice === null) return;
    label(id, choice === 'own' ? { own: true, remember, includePast } : { purposeId: choice, remember, includePast });
    if (router.canGoBack()) router.back();
    else router.replace('/');
  };

  return (
    <Screen footer={<Button label="Save label" onPress={save} disabled={choice === null} />}>
      <View>
        <T style={{ fontFamily: fonts.display, fontSize: 36, lineHeight: 44 }}>{formatKsh(transaction.amount)}</T>
        <T variant="strong">{incoming ? 'from' : 'to'} {name}</T>
        <T variant="small" muted>
          {kindName(transaction)}{transaction.partyDetail ? ` ${transaction.partyDetail}` : ''}, {longDay(dayOf(transaction.occurredAt)).replace(/^(Today|Yesterday)$/, (day) => day.toLowerCase())} at {clock(transaction.occurredAt)}
        </T>
      </View>
      <Section title={incoming ? 'Where is it from?' : 'What was it for?'}>
        <View style={{ gap: 8, marginTop: 4 }}>
          <PurposePicker flow={transaction.direction} value={typeof choice === 'number' ? choice : null} onChange={setChoice} />
          <View style={{ flexDirection: 'row' }}>
            <Chip label="My own account" icon="swap-horizontal" selected={choice === 'own'} onPress={() => setChoice('own')} />
          </View>
          {choice === 'own' && <T variant="small" muted>It won’t count as income or spending.</T>}
        </View>
      </Section>
      {transaction.partyId !== null && (
        <View>
          <Toggle label={`Remember for ${name}`} detail={incoming ? 'Label money from them the same way from now on' : 'Label payments to them the same way from now on'} value={remember} onChange={setRemember} />
          {past > 0 && (
            <Toggle label={`Also label ${past} past ${past === 1 ? 'transaction' : 'transactions'}`} detail="Only those without a label yet" value={includePast} onChange={setIncludePast} />
          )}
        </View>
      )}
    </Screen>
  );
}
