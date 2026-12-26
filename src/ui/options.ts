import type { IncomePeriod } from '../core/income';
import type { Recurrence } from '../core/schedule';
import type { Option } from './kit';

export const incomePeriods: Option<IncomePeriod>[] = [
  { value: 'monthly', label: 'Each month' },
  { value: 'fortnightly', label: 'Every two weeks' },
  { value: 'weekly', label: 'Each week' },
];

export const billRepeats: Option<Recurrence>[] = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'once', label: 'Once' },
];
