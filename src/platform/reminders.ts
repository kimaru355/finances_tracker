import * as Notifications from 'expo-notifications';
import { plannedReminders } from '../data/reminders';
import { db } from './database';

const CHANNEL = 'reminders';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true, shouldSetBadge: false, shouldShowBanner: true, shouldShowList: true,
  }),
});

let queue: Promise<void> = Promise.resolve();

async function reschedule(): Promise<void> {
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Bills and savings', importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const { at, title, body } of plannedReminders(db, Date.now())) {
    await Notifications.scheduleNotificationAsync({
      content: { title, body, data: { url: '/plan' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  }
}

/** Replaces every scheduled reminder with what is due now. Calls run one after another. */
export function refreshReminders(): Promise<void> {
  queue = queue.then(reschedule).catch((error) => console.warn('Could not schedule reminders', error));
  return queue;
}
