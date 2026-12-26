import type { ParsedParty } from './types';

const tidy = (text: string) => text.replace(/\s+/g, ' ').replace(/[\s.]+$/, '').trim();
const keyOf = (text: string) => tidy(text).toUpperCase();

/** "MAMA NJERI" becomes "Mama Njeri". Words with no vowels are left alone, since they are initials: KPLC, KCB. */
function titleCase(text: string): string {
  return tidy(text).replace(/[A-Za-z']+/g, (word) =>
    /[aeiouy]/i.test(word) ? word[0].toUpperCase() + word.slice(1).toLowerCase() : word.toUpperCase());
}

/** 0712…, 254712… and +254712… are the same line. */
export function normalisePhone(phone: string): string {
  return phone.replace(/^\+/, '').replace(/^0(?=\d{9}$)/, '254');
}

const PHONE = /^\+?(?:254|0)\d{9}$/;
const MASKED_PHONE = /^\+?\d[\d*]*\*[\d*]*$/;

/** Reads "JANE WANJIKU 0712000001", "ACACIA BANK 300600" or a bare name. */
export function personOrBusiness(text: string): ParsedParty {
  const clean = tidy(text);
  const match = /^(.*?)\s+(\+?[\d*]{5,13})$/.exec(clean);
  if (!match) return { key: `person:${keyOf(clean)}`, kind: 'person', name: titleCase(clean), detail: null };

  const [, name, number] = match;
  if (PHONE.test(number)) {
    return { key: `phone:${normalisePhone(number)}`, kind: 'person', name: titleCase(name), detail: number };
  }
  if (MASKED_PHONE.test(number)) {
    return { key: `person:${keyOf(name)}|${number}`, kind: 'person', name: titleCase(name), detail: number };
  }
  return { key: `business:${keyOf(name)}|${number}`, kind: 'business', name: titleCase(name), detail: number };
}

export function till(name: string): ParsedParty {
  return { key: `till:${keyOf(name)}`, kind: 'till', name: titleCase(name), detail: null };
}

export function paybill(name: string, account: string): ParsedParty {
  return { key: `paybill:${keyOf(name)}|${keyOf(account)}`, kind: 'paybill', name: titleCase(name), detail: tidy(account) };
}

export function agent(name: string, number: string | null): ParsedParty {
  return { key: `agent:${number ?? keyOf(name)}`, kind: 'agent', name: titleCase(name), detail: number };
}

export function airtime(phone: string | null): ParsedParty {
  return phone
    ? { key: `airtime:${normalisePhone(phone)}`, kind: 'airtime', name: `Airtime for ${phone}`, detail: phone }
    : { key: 'airtime:self', kind: 'airtime', name: 'Airtime', detail: null };
}

export function ownAccount(name: string): ParsedParty {
  return { key: `own:${keyOf(name)}`, kind: 'own', name: tidy(name), detail: null };
}
