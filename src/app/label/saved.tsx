import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { displayName } from '../../core/mpesa/party';
import { type LabelledParty, applyRuleToPast, listLabelledWithPast } from '../../data/labels';
import { change, useQuery } from '../../platform/database';
import { Button, Empty, Icon, LinkButton, Row, Screen, T } from '../../ui/kit';
import { useTheme } from '../../ui/theme';

const keyOf = (party: LabelledParty) => `${party.partyId}-${party.direction}`;

export default function SavedLabels() {
  const theme = useTheme();
  const parties = useQuery(listLabelledWithPast);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const selected = parties.filter((party) => chosen.has(keyOf(party)));
  const total = selected.reduce((sum, party) => sum + party.count, 0);
  const all = parties.length > 0 && selected.length === parties.length;

  const toggle = (key: string) => {
    const next = new Set(chosen);
    if (!next.delete(key)) next.add(key);
    setChosen(next);
  };
  const apply = () => {
    change((db) => db.transaction(() => selected.forEach((party) => applyRuleToPast(db, party.partyId, party.direction))));
    if (all) router.back();
    else setChosen(new Set());
  };

  if (!parties.length) {
    return <Screen><Empty title="Nothing to apply" detail="When you’ve labelled a recipient or sender who has older transactions, they’ll be listed here." /></Screen>;
  }
  return (
    <Screen footer={<Button label={total ? `Label ${total} ${total === 1 ? 'transaction' : 'transactions'}` : 'Choose who to label'} disabled={!total} onPress={apply} />}>
      <T>Choose whose saved label to use on their past transactions. Anything you labelled yourself stays as it is.</T>
      <View>
        <View style={{ alignItems: 'flex-end' }}>
          <LinkButton label={all ? 'Clear all' : 'Select all'} onPress={() => setChosen(all ? new Set() : new Set(parties.map(keyOf)))} />
        </View>
        {parties.map((party) => {
          const key = keyOf(party);
          const on = chosen.has(key);
          const name = displayName({ kind: party.partyKind, name: party.partyName, detail: party.partyDetail, via: party.partyVia });
          const labelName = party.own ? 'Your own account' : party.purposeName;
          return (
            <Row
              key={key}
              left={<Icon name={on ? 'checkbox' : 'square-outline'} size={24} color={on ? theme.accent : theme.muted} />}
              title={name}
              detail={`${party.direction === 'in' ? 'Money from them' : 'Payments to them'}: ${labelName}`}
              value={String(party.count)}
              accessibilityLabel={`${name}, ${labelName}, ${party.count} transactions, ${on ? 'selected' : 'not selected'}`}
              onPress={() => toggle(key)}
            />
          );
        })}
      </View>
    </Screen>
  );
}
