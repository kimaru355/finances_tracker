import { useState } from 'react';
import { View } from 'react-native';
import { type Flow, addPurpose, listPurposes } from '../data/purposes';
import { change, useQuery } from '../platform/database';
import { Button, Chip, Choices, Field } from './kit';

export function PurposePicker({ flow, value, onChange }: { flow: Flow; value: number | null; onChange: (id: number) => void }) {
  const purposes = useQuery((db) => listPurposes(db, flow), [flow]);
  const [typed, setTyped] = useState<string | null>(null);

  const add = () => {
    if (!typed?.trim()) return;
    onChange(change((db) => addPurpose(db, typed, flow)));
    setTyped(null);
  };

  return (
    <View style={{ gap: 12 }}>
      <Choices options={purposes.map(({ id, name, colour }) => ({ value: id, label: name, colour }))} value={value} onChange={onChange}>
        {typed === null && <Chip label="New purpose" icon="add" selected={false} onPress={() => setTyped('')} />}
      </Choices>
      {typed !== null && (
        <View style={{ gap: 4 }}>
          <Field label="New purpose" placeholder="Salon" autoFocus value={typed} onChangeText={setTyped} onSubmitEditing={add} returnKeyType="done" maxLength={30} />
          <View style={{ flexDirection: 'row' }}>
            <Button label="Add purpose" kind="plain" onPress={add} disabled={!typed.trim()} />
            <Button label="Cancel" kind="plain" onPress={() => setTyped(null)} />
          </View>
        </View>
      )}
    </View>
  );
}
