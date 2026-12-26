export type IncomePeriod = 'weekly' | 'fortnightly' | 'monthly';

const PER_YEAR: Record<IncomePeriod, number> = { weekly: 52, fortnightly: 26, monthly: 12 };

export const monthlyExpected = (amount: number, period: IncomePeriod) => Math.round((amount * PER_YEAR[period]) / 12);
