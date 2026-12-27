import { BANKS } from '../core/bank/layouts';
import { Screen, Section, T } from '../ui/kit';

export default function Privacy() {
  return (
    <Screen>
      <Section title="What is read">
        <T>In automatic mode the app reads SMS messages from M-PESA and these senders, including when it is closed: {Object.values(BANKS).join(', ')}. Messages from anyone else are skipped, and so are one-time codes and adverts from the banks.</T>
      </Section>
      <Section title="What is kept">
        <T>The amount, fee, date, transaction code, bank, and the name and number or account of the other party. The message itself is not kept, unless the app could not read it. Those are listed under Messages to check, and erased once you deal with them.</T>
      </Section>
      <Section title="Where it is kept">
        <T>Only on this phone. The app has no internet access and is left out of Android’s cloud backup, so uninstalling it erases your records.</T>
      </Section>
      <Section title="Turning it off">
        <T>Choose “By hand” in Settings and messages are no longer read. You can also remove SMS access in the phone’s settings.</T>
      </Section>
    </Screen>
  );
}
