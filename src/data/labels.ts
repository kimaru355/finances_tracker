import { isAirtime } from '../core/mpesa/party';
import type { ParsedParty, PartyKind } from '../core/mpesa/types';
import type { Db } from './db';
import type { Flow } from './purposes';
import { UNLABELLED, getTransaction } from './transactions';

/** What to do with payments to a recipient, or money from a sender. */
export type Rule = { type: 'purpose'; purposeId: number } | { type: 'ask' } | { type: 'own' };

export function getPartyRule(db: Db, partyId: number, direction: Flow): Rule | null {
  return toRule(db.get('SELECT type, purpose_id AS purposeId FROM rules WHERE party_id = ? AND direction = ?', partyId, direction));
}

function toRule(row: { type: string; purposeId: number | null } | null): Rule | null {
  if (!row) return null;
  if (row.type === 'purpose') return row.purposeId === null ? null : { type: 'purpose', purposeId: row.purposeId };
  return { type: row.type as 'ask' | 'own' };
}

/** What the app files by itself: what the user chose for this party, or else airtime and bundles. */
export function automaticLabel(db: Db, party: Pick<ParsedParty, 'kind' | 'name' | 'detail'>, partyId: number, direction: Flow, useRules: boolean): Rule | null {
  const rule = getPartyRule(db, partyId, direction);
  if (rule) return useRules ? rule : null;
  if (direction !== 'out' || !isAirtime(party)) return null;
  const airtime = db.get<{ id: number }>(`SELECT id FROM purposes WHERE role = 'airtime' AND archived = 0`);
  return airtime && { type: 'purpose', purposeId: airtime.id };
}

/** An own account is the user's in both directions, so that rule is kept for both or neither. */
export function setPartyRule(db: Db, partyId: number, direction: Flow, rule: Rule | null): void {
  if (rule?.type === 'own' || getPartyRule(db, partyId, direction)?.type === 'own') {
    db.run('DELETE FROM rules WHERE party_id = ?', partyId);
  } else {
    db.run('DELETE FROM rules WHERE party_id = ? AND direction = ?', partyId, direction);
  }
  if (!rule) return;
  for (const way of rule.type === 'own' ? (['in', 'out'] as const) : [direction]) {
    db.run('INSERT INTO rules (party_id, direction, type, purpose_id) VALUES (?, ?, ?, ?)',
      partyId, way, rule.type, rule.type === 'purpose' ? rule.purposeId : null);
  }
}

/** Files unlabelled transactions with this party. Anything the user already labelled is left alone. */
export function fileUnlabelled(db: Db, partyId: number, direction: Flow, rule: Rule, onlyNew: boolean): number {
  if (rule.type === 'ask') return 0;
  return db.run(
    `UPDATE transactions AS t SET purpose_id = ?, own = ?
     WHERE t.party_id = ? AND t.direction = ? AND t.deleted = 0 AND ${UNLABELLED} ${onlyNew ? 'AND t.imported = 0' : ''}`,
    rule.type === 'purpose' ? rule.purposeId : null, rule.type === 'own' ? 1 : 0, partyId, direction,
  ).changes;
}

export type Label = ({ purposeId: number; own?: undefined } | { own: true; purposeId?: undefined }) & {
  /** Use the same label for this recipient or sender from now on. */
  remember: boolean;
  /** Also label their earlier imported transactions. */
  includePast?: boolean;
};

export function labelTransaction(db: Db, id: number, label: Label): { alsoLabelled: number } {
  return db.transaction(() => {
    const transaction = getTransaction(db, id);
    if (!transaction) return { alsoLabelled: 0 };
    const rule: Rule = label.own ? { type: 'own' } : { type: 'purpose', purposeId: label.purposeId };
    db.run('UPDATE transactions SET purpose_id = ?, own = ? WHERE id = ?', label.own ? null : label.purposeId, label.own ? 1 : 0, id);

    const { partyId, direction } = transaction;
    if (partyId === null || direction === 'none') return { alsoLabelled: 0 };
    if (label.remember) setPartyRule(db, partyId, direction, rule);
    if (!label.remember && !label.includePast) return { alsoLabelled: 0 };
    return { alsoLabelled: fileUnlabelled(db, partyId, direction, rule, !label.includePast) };
  });
}

/** How many other imported transactions a label could also cover. */
export function countPastUnlabelled(db: Db, partyId: number, direction: Flow, exceptId = 0): number {
  return db.get<{ n: number }>(
    `SELECT COUNT(*) AS n FROM transactions t
     WHERE t.party_id = ? AND t.direction = ? AND t.id != ? AND t.imported = 1 AND t.deleted = 0 AND ${UNLABELLED}`,
    partyId, direction, exceptId,
  )!.n;
}

export interface LabelledParty {
  partyId: number;
  partyName: string;
  partyDetail: string | null;
  partyKind: PartyKind;
  partyVia: string | null;
  direction: Flow;
  own: boolean;
  purposeName: string | null;
  purposeColour: number | null;
  /** Unlabelled transactions the saved label would cover. */
  count: number;
}

const LABELLED = `
  SELECT r.party_id AS partyId, a.name AS partyName, a.detail AS partyDetail, a.kind AS partyKind, a.via AS partyVia, r.direction,
    r.type = 'own' AS own, p.name AS purposeName, p.colour AS purposeColour, COUNT(t.id) AS count
  FROM rules r
  JOIN parties a ON a.id = r.party_id
  LEFT JOIN purposes p ON p.id = r.purpose_id
  LEFT JOIN transactions t ON t.party_id = r.party_id AND t.direction = r.direction AND t.deleted = 0 AND ${UNLABELLED}
  WHERE r.type != 'ask'
  GROUP BY r.party_id, r.direction`;

/** Remembered recipients and senders who have transactions still to label. */
export function listLabelledWithPast(db: Db): LabelledParty[] {
  return db.all<Omit<LabelledParty, 'own'> & { own: number }>(`${LABELLED} HAVING COUNT(t.id) > 0 ORDER BY count DESC, a.name`)
    .map((row) => ({ ...row, own: !!row.own }));
}

/** Uses what is remembered for this party on everything of theirs still unlabelled. Returns how many. */
export function applyRuleToPast(db: Db, partyId: number, direction: Flow): number {
  const rule = getPartyRule(db, partyId, direction);
  return rule ? fileUnlabelled(db, partyId, direction, rule, false) : 0;
}

export interface PartyListItem {
  id: number;
  name: string;
  detail: string | null;
  kind: PartyKind;
  via: string | null;
  direction: Flow;
  ruleType: Rule['type'] | null;
  purposeName: string | null;
  purposeColour: number | null;
  count: number;
  total: number;
}

/** Everyone the user has paid or been paid by, once for each direction. */
export function listParties(db: Db, search = ''): PartyListItem[] {
  return db.all(
    `SELECT a.id, a.name, a.detail, a.kind, a.via, t.direction, r.type AS ruleType,
       p.name AS purposeName, p.colour AS purposeColour, COUNT(*) AS count, SUM(t.amount) AS total
     FROM transactions t
     JOIN parties a ON a.id = t.party_id
     LEFT JOIN rules r ON r.party_id = a.id AND r.direction = t.direction
     LEFT JOIN purposes p ON p.id = r.purpose_id
     WHERE t.deleted = 0 AND t.direction != 'none' AND (a.name LIKE ?1 ESCAPE '\\' OR a.detail LIKE ?1 ESCAPE '\\')
     GROUP BY a.id, t.direction ORDER BY MAX(t.occurred_at) DESC`,
    `%${search.trim().replace(/[\\%_]/g, '\\$&')}%`,
  );
}
