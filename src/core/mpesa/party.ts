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

/** "ACACIA SPA via KCB" is Acacia Spa, paid through KCB. */
export function splitVia(name: string): Pick<ParsedParty, 'name' | 'via'> {
  const match = /^(.+?) via (\S+(?: bank)?)$/i.exec(tidy(name));
  return match ? { name: titleCase(match[1]), via: titleCase(match[2]) } : { name: titleCase(name) };
}

export function till(name: string): ParsedParty {
  return { key: `till:${keyOf(name)}`, kind: 'till', ...splitVia(name), detail: null };
}

export function paybill(name: string, account: string | null): ParsedParty {
  return { key: `paybill:${keyOf(name)}|${keyOf(account ?? '')}`, kind: 'paybill', ...splitVia(name), detail: account && tidy(account) };
}

/** A shop paid by card. Banks add how the payment was routed and that it is still pending. */
export function shop(name: string): ParsedParty {
  const clean = tidy(name.replace(/^PWL\*/i, '').replace(/\*/g, ' ').replace(/ (?:pending|hold only)\s*$/i, ''));
  return { key: `card:${keyOf(clean)}`, kind: 'card', name: titleCase(clean), detail: null };
}

/** Paybills that banks share between many businesses, so only the account number tells them apart. */
const SHARED_PAYBILL = /\b(?:KCB|Equity|I ?& ?M|IM Bank|Bank|NBK|LOOP|Sacco)\b/i;

/** The name to show. A shared paybill gets its account number until the bank says whose it is. */
export function displayName({ kind, name, detail, via }: { kind: string | null; name: string; detail: string | null; via: string | null }): string {
  return kind === 'paybill' && detail && !via && SHARED_PAYBILL.test(name) ? `${name} ${detail}` : name;
}

const AIRTIME = /^(?:Safaricom (?:.*\b)?(?:Bundles?|Offers?|Airtime|Minutes|SMS)\b|(?:Airtel|Telkom)\b.*\b(?:Bundles?|Offers?|Airtime)\b|Okoa (?:Jahazi|Data|Minutes))/i;

/** Airtime, data bundles and Safaricom's offers, however they were paid for. */
export function isAirtime({ kind, name, detail }: Pick<ParsedParty, 'kind' | 'name' | 'detail'>): boolean {
  return kind === 'airtime' || (AIRTIME.test(name) && !(kind === 'person' && detail));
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

const SAVINGS = /^(?:Safaricom )?(?:(Zi+di+)|M-?\s?Shwari)(?: (?:MMF|Money Market Fund|Pochi|Trader|Lock Savings|Savings|Account))*$/i;

/**
 * Ziidi and M-Shwari are the user's own savings, however a message names them. Only the whole name counts:
 * "Ziidi Beauty Shop", or a person with a phone number, is someone else.
 */
export function savingsAccount({ kind, name, detail }: Pick<ParsedParty, 'kind' | 'name' | 'detail'>): ParsedParty | null {
  const match = kind === 'person' && detail ? null : SAVINGS.exec(name);
  return match && ownAccount(match[1] ? 'Ziidi' : 'M-Shwari');
}
