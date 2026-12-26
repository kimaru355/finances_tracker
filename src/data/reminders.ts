import { formatKsh } from '../core/money';
import { reminderTimes } from '../core/schedule';
import { addDays, dayOf, shortDay } from '../core/time';
import { listBills } from './bills';
import type { Db } from './db';
import { listSavings } from './savings';

export interface Reminder {
  at: number;
  title: string;
  body: string;
}

/** Android allows an app 500 alarms. Later ones are added as earlier ones pass. */
const LIMIT = 200;

/** Every reminder to schedule now, soonest first. */
export function plannedReminders(db: Db, now: number): Reminder[] {
  const reminders: Reminder[] = [];

  for (const { name, amount, nextDue: due } of listBills(db)) {
    if (!due) continue;
    for (const at of reminderTimes(due, now, { before: 1, after: 14 })) {
      const day = dayOf(at);
      const title =
        day === due ? `${name} is due today`
        : day === addDays(due, -1) ? `${name} is due tomorrow`
        : `${name} is unpaid, due ${shortDay(due)}`;
      reminders.push({ at, title, body: formatKsh(amount) });
    }
  }

  for (const { name, amount, nextDue: due } of listSavings(db)) {
    if (!due) continue;
    for (const at of reminderTimes(due, now, { before: 0, after: 3 })) {
      reminders.push({ at, title: `Time to save for ${name}`, body: amount === null ? 'Record it when you have.' : formatKsh(amount) });
    }
  }

  return reminders.sort((a, b) => a.at - b.at).slice(0, LIMIT);
}
