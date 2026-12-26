import { addDays, dayOf, shiftMonth, timeAt } from './time';

export type Recurrence = 'once' | 'weekly' | 'monthly' | 'yearly';

const REMINDER_HOUR = 9;

/** `anchorDay` is the day of the month first chosen, so a bill due on the 31st returns to it after February. */
function shift(day: string, recurrence: Recurrence, anchorDay: number, by: 1 | -1): string | null {
  if (recurrence === 'once') return null;
  if (recurrence === 'weekly') return addDays(day, 7 * by);
  const [year, month] = day.split('-').map(Number);
  const target = shiftMonth(year, month - 1, by * (recurrence === 'yearly' ? 12 : 1));
  const lastDay = new Date(Date.UTC(target.year, target.month + 1, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${target.year}-${pad(target.month + 1)}-${pad(Math.min(anchorDay, lastDay))}`;
}

export const nextDue = (day: string, recurrence: Recurrence, anchorDay: number) => shift(day, recurrence, anchorDay, 1);
export const previousDue = (day: string, recurrence: Recurrence, anchorDay: number) => shift(day, recurrence, anchorDay, -1);

/** Nine in the morning on each reminder day still ahead: before the due day, on it, then daily while unpaid. */
export function reminderTimes(due: string, now: number, { before, after }: { before: number; after: number }): number[] {
  const today = dayOf(now);
  const last = addDays(due > today ? due : today, after);
  const times: number[] = [];
  const early = addDays(due, -before);
  for (let day = early > today ? early : today; day <= last; day = addDays(day, 1)) {
    const time = timeAt(day, REMINDER_HOUR);
    if (time > now) times.push(time);
  }
  return times;
}
