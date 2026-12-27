import { beforeEach, describe, expect, test } from 'vitest';
import type { Db } from '../src/data/db';
import { type Message, ingest, listUnread } from '../src/data/ingest';
import { getPartyRule, labelTransaction } from '../src/data/labels';
import { listPurposes } from '../src/data/purposes';
import { monthSummary } from '../src/data/summary';
import { deleteTransaction, listTransactions } from '../src/data/transactions';
import { at, code, sms, testDb } from './helpers';

let db: Db;
beforeEach(() => { db = testDb(); });
const purpose = (name: string) => listPurposes(db, 'out').find((p) => p.name === name)!.id;
const december = () => monthSummary(db, 2026, 11);

const WHEN = '2026-12-04T15:00';
const from = (sender: string, body: string, when = WHEN): Message => ({ sender, body, receivedAt: at(when) + 5_000 });
const paybill = (id: string, amount: number, name: string, account: string, when = WHEN): Message => ({
  body: `${id} Confirmed. Ksh${amount}.00 sent to ${name} for account ${account} on 4/12/26 at 3:00 PM New M-PESA balance is Ksh900.00. Transaction cost, Ksh5.00.`,
  receivedAt: at(when),
});
const kcb = (id: string, name = 'ACACIA STORES', account = '7000001') =>
  from('KCB', `Confirmed Ksh 340.00 received in A/C ${name} ${account} on 04/12/2026 03:00 PM. M-PESA Ref ${id}. To reverse, forward this SMS to 16120`);
const fromBankApp = (id: string, amount: number): Message => ({
  body: `${id} Confirmed. You have received Ksh${amount}.00 from IM BANK LIMITED- APP on 4/12/26 at 3:00 PM. New M-PESA balance is Ksh900.00.`, receivedAt: at(WHEN),
});
const toMpesa = (id: string, amount: number, phone = '254712000001', name = 'JANE WANJIKU') =>
  from('IANDMBANK', `Bank to M-PESA transfer of KES ${amount}.00 to ${phone} - ${name} successfully processed. Transaction Ref ID: 5906AAAA7488. M-PESA Ref ID: ${id}.`);
const loopTopUp = (id: string, amount: number) =>
  from('LOOP', `KES ${amount}.00 received from M-PESA on 04/12/2026 15:00:28. M-PESA Ref ${id}. LOOP Ref NHEMAAAAAAAB.`);
const card = (amount: number, shop = 'PWL*Glovo', time = '15:30:00') =>
  from('LOOP', `JANE, Online transaction of KES.${amount}.00 has been approved on your card ending **0001 at ${shop} on 04/12/2026 ${time}.`);

describe('Lipa na KCB and other bank paybills', () => {
  test('show the business once the bank names it, whichever message comes first', () => {
    const [one, two] = [code(), code()];
    ingest(db, [paybill(one, 320, 'Lipa na KCB', '7000001'), kcb(one)]);
    ingest(db, [kcb(two, 'OTHER SHOP', '7000009'), paybill(two, 50, 'Lipa na KCB', '7000009')]);
    expect(listTransactions(db).map((t) => [t.partyName, t.partyDetail, t.partyVia])).toEqual([
      ['Other Shop', '7000009', 'Lipa Na KCB'], ['Acacia Stores', '7000001', 'Lipa Na KCB'],
    ]);
  });

  test('ask again under the business’s name, then remember it for the paybill account', () => {
    const [one, two] = [code(), code()];
    expect(ingest(db, [paybill(one, 320, 'Lipa na KCB', '7000001')]).toLabel).toHaveLength(1);
    const [asked] = ingest(db, [kcb(one)]).toLabel;
    expect(asked.partyName).toBe('Acacia Stores');
    labelTransaction(db, asked.id, { purposeId: purpose('Shopping'), remember: true });

    expect(ingest(db, [paybill(two, 100, 'Lipa na KCB', '7000001')]).toLabel).toEqual([]);
    expect(listTransactions(db)[0]).toMatchObject({ partyName: 'Acacia Stores', purposeName: 'Shopping' });
  });

  test('a name M-Pesa already gives is kept', () => {
    const id = code();
    ingest(db, [paybill(id, 320, 'Acacia Spa via KCB', 'Jane'), kcb(id, 'ACACIA', '7000001')]);
    expect(listTransactions(db)[0]).toMatchObject({ partyName: 'Acacia Spa', partyVia: 'KCB' });
  });

  test('a payer’s name replaces the bank’s shared sender', () => {
    const id = code();
    ingest(db, [fromBankApp(id, 1600), from('IANDMBANK', `You have received KES 1,600.00 from PETER OTIENO - KES ACC. Transaction Ref ID: 5706AAAA5712. Mpesa Ref ID: ${id}. Bank to Mpesa Ni Sare.`)]);
    expect(listTransactions(db)[0]).toMatchObject({ partyName: 'Peter Otieno', direction: 'in', own: false });
    expect(december().income).toBe(160_000);
  });
});

describe('moving money between the user’s own bank and M-Pesa', () => {
  test.each(['M-Pesa first', 'bank first'])('counts as neither income nor spending: %s', (order) => {
    const [out, back] = [code(), code()];
    const pairs = [[paybill(out, 5000, 'LOOP C2B', '420000000001'), loopTopUp(out, 5000)], [fromBankApp(back, 2000), toMpesa(back, 2000)]];
    for (const pair of pairs) for (const message of order === 'bank first' ? pair.reverse() : pair) ingest(db, [message]);
    expect(december()).toMatchObject({ income: 0, spending: 0, fees: 500 });
    expect(listTransactions(db)).toHaveLength(2);
    expect(listTransactions(db).map((t) => t.partyName).sort()).toEqual(['I&M Bank', 'LOOP']);
  });

  test('the first top-up withdraws the question, and later ones never ask', () => {
    const [one, two] = [code(), code()];
    const [asked] = ingest(db, [paybill(one, 5000, 'LOOP C2B', '420000000001')]).toLabel;
    const result = ingest(db, [loopTopUp(one, 5000)]);
    expect(result).toMatchObject({ toLabel: [], settled: [asked.id] });
    expect(getPartyRule(db, asked.partyId!, 'out')).toEqual({ type: 'own' });
    expect(ingest(db, [paybill(two, 100, 'LOOP C2B', '420000000001')]).toLabel).toEqual([]);
  });

  test('the user’s number is learnt, so the bank’s message alone does not ask next time', () => {
    const one = code();
    ingest(db, [fromBankApp(one, 2000), toMpesa(one, 2000)]);
    expect(ingest(db, [toMpesa(code(), 700)]).toLabel).toEqual([]);
    expect(december().spending).toBe(0);
  });

  test('a bank transfer to someone else’s M-Pesa is spending', () => {
    const [sent] = ingest(db, [toMpesa(code(), 700, '254722000002', 'PETER OTIENO')]).toLabel;
    expect(sent).toMatchObject({ partyName: 'Peter Otieno', bank: 'I&M Bank', amount: 70_000 });
    expect(december().spending).toBe(70_000);
  });

  test('a bank fee is added to the M-Pesa side', () => {
    const id = code();
    ingest(db, [fromBankApp(id, 200), from('LOOP', `JANE, your M-Pesa transfer of KES 200.00 to 254712000001 has been successfully processed. Fee charged is KES.6.25. LOOP Ref NHEMAAAAAAAA, M-Pesa Ref ${id} on 04/12/2026 15:00:06.`)]);
    expect(december()).toMatchObject({ income: 0, spending: 0, fees: 625 });
  });

  test('KCB links its two messages through its own reference', () => {
    const id = code();
    const sent = from('KCB', 'KD5M9Q2XZC completed.KES 1,000.00 sent to M-PESA 254712000001 on 04/12/2026 at 3:00 PM.Transaction cost KES 55.50 Incl. Tax Amount KES 5.50.');
    const received = from('KCB', `You have received KES 1000.0 from JANE WANJIKU. M-PESA Ref ${id}. Transaction Ref No KD5M9Q2XZC`);
    ingest(db, [sent, sms.receive(id, 1000, WHEN, 'KCB 522522'), received]);
    expect(december()).toMatchObject({ income: 0, spending: 0 });
  });

  test('a Fuliza notice with the same code is left alone', () => {
    const id = code();
    ingest(db, [sms.fuliza(id, 50, WHEN), paybill(id, 50, 'LOOP C2B', '420000000001'), loopTopUp(id, 50)]);
    expect(listTransactions(db).map((t) => [t.kind, t.own]).sort()).toEqual([['fuliza', false], ['paybill', true]]);
  });
});

describe('PesaLink', () => {
  const sent = (name: string) => from('KCB', `KES 41,300.00 SEND TO PESALINK from 131****001 to - ${name} 019****771 on 2026-12-04 03:00:09 PM. Cost KES 20.00 incl. Tax.`);
  const credited = from('IANDMBANK', 'Dear Customer,You have received KES 41300 via PesaLink into Acc 01900000004771 Tran Ref 00010057AAAAAAAAAAAB. For enquiry,call 020 3221000. IM Bank.');
  const noticeOut = (name: string) => from('PESALINK', `KES 41,300 sent to ${name} A/C ****4771. TUMA DIRECT na Pesalink.`, '2026-12-04T15:06');
  const noticeIn = (name: string) => from('PESALINK', `KES 41,300 received from ${name} into A/C ****4771. TUMA DIRECT na Pesalink.`, '2026-12-04T15:06');

  test('between the user’s own banks is one move, from four messages', () => {
    const [asked] = ingest(db, [sent('JANE WANJIKU')]).toLabel;
    expect(ingest(db, [credited, noticeOut('JANE WANJIKU'), noticeIn('JANE WANJIKU')])).toMatchObject({ toLabel: [], settled: [asked.id] });
    expect(listTransactions(db)).toHaveLength(1);
    expect(december()).toMatchObject({ income: 0, spending: 0, fees: 2_000 });
  });

  test('to someone else is one payment', () => {
    ingest(db, [sent('PETER OTIENO'), noticeOut('PETER OTIENO')]);
    expect(listTransactions(db)).toHaveLength(1);
    expect(december().spending).toBe(4_130_000);
  });

  test('from someone else is one receipt, under their name', () => {
    ingest(db, [credited, noticeIn('PETER OTIENO')]);
    expect(listTransactions(db)).toMatchObject([{ partyName: 'Peter Otieno', direction: 'in', bank: 'I&M Bank' }]);
    expect(december().income).toBe(4_130_000);
  });

  test('the same amount on another day is a new payment', () => {
    ingest(db, [noticeOut('PETER OTIENO'), { ...noticeOut('PETER OTIENO'), receivedAt: at('2026-12-09T09:00') }]);
    expect(listTransactions(db)).toHaveLength(2);
  });
});

describe('card payments', () => {
  test('are spending, asked about once per shop', () => {
    const [asked] = ingest(db, [card(2468)]).toLabel;
    expect(asked).toMatchObject({ kind: 'card', partyName: 'Glovo', bank: 'LOOP' });
    labelTransaction(db, asked.id, { purposeId: purpose('Food'), remember: true });
    expect(ingest(db, [card(1200, 'PWL*Glovo', '16:00:00')]).toLabel).toEqual([]);
    expect(december().byPurpose).toMatchObject([{ name: 'Food', amount: 366_800 }]);
  });

  test('are not added twice when the inbox is scanned again, even once deleted', () => {
    const [asked] = ingest(db, [card(2468)]).toLabel;
    const again = { ...card(2468), receivedAt: card(2468).receivedAt + 900 };
    expect(ingest(db, [again]).added).toBe(0);
    deleteTransaction(db, asked.id);
    expect(ingest(db, [again]).added).toBe(0);
    expect(listTransactions(db)).toEqual([]);
  });
});

test('an unknown bank message is set aside with its sender, unless M-Pesa already told of it', () => {
  const id = code();
  ingest(db, [
    paybill(id, 320, 'Lipa na KCB', '7000001'),
    from('KCB', `Ksh 340.00 was paid in a brand new wording. M-PESA Ref ${id}.`),
    from('IANDMBANK', 'Your account has been debited KES 700.00 at ACACIA ATM on 04/12/2026.'),
    from('LOOP', 'JANE, your OTP is 123456 for the transaction of KES 1,000.00 at Glovo on your card ending *0001.'),
  ]);
  expect(listUnread(db)).toMatchObject([{ sender: 'IANDMBANK' }]);
});
