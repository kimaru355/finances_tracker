import { router } from 'expo-router';
import { View } from 'react-native';
import { bankOf } from '../core/bank/parse';
import { dayOf, longDay } from '../core/time';
import { listUnread, resolveUnread } from '../data/ingest';
import { change, useQuery } from '../platform/database';
import { Button, Empty, Screen, T } from '../ui/kit';
import { useTheme } from '../ui/theme';

export default function Unread() {
  const theme = useTheme();
  const messages = useQuery(listUnread);
  if (!messages.length) {
    return <Screen><Empty title="Nothing to check" detail="If M-Pesa or your bank sends a message the app can’t read, it will be listed here so no payment is missed." /></Screen>;
  }
  return (
    <Screen>
      <T>The app couldn’t work out these messages. Some are in a wording it doesn’t know, and some are card payments in another currency, where only you can see what was charged in shillings. Add the payment yourself, or dismiss the message. Either way its text is then erased.</T>
      {messages.map((message) => (
        <View key={message.id} style={{ gap: 8, borderTopWidth: 1, borderColor: theme.line, paddingTop: 16 }}>
          <T variant="small" muted>{bankOf(message.sender) ?? 'M-Pesa'}, {longDay(dayOf(message.receivedAt)).replace(/^(Today|Yesterday)$/, (day) => day.toLowerCase())}</T>
          <T selectable>{message.body}</T>
          <View style={{ flexDirection: 'row' }}>
            <Button label="Add payment" kind="plain" onPress={() => router.push(`/transaction/new?unread=${message.id}`)} />
            <Button label="Dismiss" kind="plain" onPress={() => change((db) => resolveUnread(db, message.id))} />
          </View>
        </View>
      ))}
    </Screen>
  );
}
