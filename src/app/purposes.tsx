import { useState } from 'react';
import { Alert, View } from 'react-native';
import { type Flow, type Purpose, addPurpose, listPurposes, removePurpose, renamePurpose } from '../data/purposes';
import { change, useQuery } from '../platform/database';
import { Button, Choices, Field, Icon, Row, Screen, Swatch } from '../ui/kit';
import { useTheme } from '../ui/theme';

export default function Purposes() {
  const theme = useTheme();
  const [flow, setFlow] = useState<Flow>('out');
  const purposes = useQuery((db) => listPurposes(db, flow), [flow]);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<Purpose | null>(null);
  const [newName, setNewName] = useState('');
  const [taken, setTaken] = useState(false);

  const add = () => {
    if (!name.trim()) return;
    change((db) => addPurpose(db, name, flow));
    setName('');
  };
  const rename = () => {
    if (!editing) return;
    if (change((db) => renamePurpose(db, editing.id, newName))) setEditing(null);
    else setTaken(true);
  };
  const confirmRemove = (purpose: Purpose) =>
    Alert.alert(`Remove ${purpose.name}?`, 'Transactions already labelled with it keep the label. You’ll be asked again about recipients remembered with it.', [
      { text: 'Keep it' },
      { text: 'Remove', style: 'destructive', onPress: () => { change((db) => removePurpose(db, purpose.id)); setEditing(null); } },
    ]);

  return (
    <Screen>
      <Choices<Flow> options={[{ value: 'out', label: 'Spending' }, { value: 'in', label: 'Income' }]} value={flow} onChange={(next) => { setFlow(next); setEditing(null); }} />
      <View>
        {purposes.map((purpose) =>
          editing?.id === purpose.id ? (
            <View key={purpose.id} style={{ paddingVertical: 12, gap: 4 }}>
              <Field label="Name" autoFocus value={newName} maxLength={30} onChangeText={(text) => { setNewName(text); setTaken(false); }} onSubmitEditing={rename} error={taken ? 'Another purpose already has this name.' : null} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
                <Button label="Save" kind="plain" onPress={rename} disabled={!newName.trim()} />
                <Button label="Cancel" kind="plain" onPress={() => setEditing(null)} />
                <Button label="Remove" kind="danger" onPress={() => confirmRemove(purpose)} />
              </View>
            </View>
          ) : (
            <Row
              key={purpose.id}
              left={<Swatch colour={purpose.colour} />}
              title={purpose.name}
              right={<Icon name="create-outline" size={20} color={theme.muted} />}
              accessibilityLabel={`Edit ${purpose.name}`}
              onPress={() => { setEditing(purpose); setNewName(purpose.name); setTaken(false); }}
            />
          ))}
      </View>
      <View style={{ gap: 8 }}>
        <Field label="Add a purpose" placeholder={flow === 'out' ? 'Salon' : 'Rent from tenants'} value={name} onChangeText={setName} onSubmitEditing={add} maxLength={30} />
        <Button label="Add purpose" onPress={add} disabled={!name.trim()} />
      </View>
    </Screen>
  );
}
