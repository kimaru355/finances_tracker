import { describe, expect, test } from 'vitest';
import { parseMpesa } from '../src/core/mpesa/parse';

// Names are invented and numbers masked or made up. Layouts follow M-Pesa's message formats.
const RECEIVED = Date.parse('2026-12-20T09:00:00+03:00');
const at = (iso: string) => Date.parse(`${iso}:00+03:00`);
const parse = (body: string) => parseMpesa(body, RECEIVED);
const tx = (body: string) => {
  const result = parse(body);
  if (result.type !== 'transaction') throw new Error(`expected a transaction, got ${result.type}`);
  return result.transaction;
};

describe('payments out', () => {
  test('send to a person', () => {
    expect(
      tx('TLK4H7L2P0 Confirmed. Ksh1,500.00 sent to JANE  WANJIKU 0712000001 on 19/12/26 at 3:45 PM. New M-PESA balance is Ksh1,234.56. Transaction cost, Ksh23.00. Amount you can transact within the day is 498,500.00.'),
    ).toEqual({
      code: 'TLK4H7L2P0', kind: 'send', direction: 'out', amount: 150000, fee: 2300,
      occurredAt: at('2026-12-19T15:45'), balance: 123456,
      party: { key: 'phone:254712000001', kind: 'person', name: 'Jane Wanjiku', detail: '0712000001' },
    });
  });

  test('the same person written with 254 has the same key', () => {
    expect(tx('TLK4H7L2P1 Confirmed. Ksh10.00 sent to JANE WANJIKU 254712000001 on 1/2/26 at 12:05 AM. New M-PESA balance is Ksh1.00. Transaction cost, Ksh0.00.'))
      .toMatchObject({ party: { key: 'phone:254712000001' }, occurredAt: at('2026-02-01T00:05') });
  });

  test('a masked number is matched together with the name', () => {
    expect(tx('TLK4H7L2P2 Confirmed. Ksh10.00 sent to JANE WANJIKU 0712***001 on 1/2/26 at 12:05 PM. New M-PESA balance is Ksh1.00. Transaction cost, Ksh0.00.').party)
      .toEqual({ key: 'person:JANE WANJIKU|0712***001', kind: 'person', name: 'Jane Wanjiku', detail: '0712***001' });
  });

  test('a person with no number shown', () => {
    expect(tx('TLK4H7L2P3 Confirmed. Ksh10.00 sent to JANE WANJIKU on 1/2/26 at 12:05 PM. New M-PESA balance is Ksh1.00. Transaction cost, Ksh0.00.').party)
      .toEqual({ key: 'person:JANE WANJIKU', kind: 'person', name: 'Jane Wanjiku', detail: null });
  });

  test('till', () => {
    expect(tx('TLK4H7L2P4 Confirmed. Ksh250.00 paid to MAMA NJERI GROCERIES. on 19/12/26 at 3:45 PM.New M-PESA balance is Ksh984.56. Transaction cost, Ksh0.00. Amount you can transact within the day is 499,750.00.'))
      .toMatchObject({ kind: 'till', direction: 'out', amount: 25000, fee: 0,
        party: { key: 'till:MAMA NJERI GROCERIES', kind: 'till', name: 'Mama Njeri Groceries', detail: null } });
  });

  test('paybill keeps business and account together', () => {
    const make = (account: string) =>
      tx(`TLK4H7L2P5 Confirmed. Ksh1,500.00 sent to KPLC PREPAID for account ${account} on 19/12/26 at 3:45 PM New M-PESA balance is Ksh984.56. Transaction cost, Ksh23.00.`);
    expect(make('14200000001')).toMatchObject({ kind: 'paybill', amount: 150000, fee: 2300,
      party: { key: 'paybill:KPLC PREPAID|14200000001', kind: 'paybill', name: 'KPLC Prepaid', detail: '14200000001' } });
    expect(make('14200000002').party!.key).not.toBe(make('14200000001').party!.key);
  });

  test('paybill account with spaces and mixed case', () => {
    expect(tx('TLK4H7L2P6 Confirmed. Ksh100.00 sent to CO-OP BANK for account House 4b on 19/12/26 at 3:45 PM. New M-PESA balance is Ksh1.00. Transaction cost, Ksh0.00.').party!.key)
      .toBe('paybill:CO-OP BANK|HOUSE 4B');
  });

  test('airtime for own line', () => {
    expect(tx('TLK4H7L2P7 confirmed.You bought Ksh50.00 of airtime on 19/12/26 at 3:45 PM.New M-PESA balance is Ksh1.00. Transaction cost, Ksh0.00.'))
      .toMatchObject({ kind: 'airtime', direction: 'out', amount: 5000, party: { key: 'airtime:self', name: 'Airtime' } });
  });

  test('airtime for another number', () => {
    expect(tx('TLK4H7L2P8 confirmed.You bought Ksh50.00 of airtime for 0712000001 on 19/12/26 at 3:45 PM.New M-PESA balance is Ksh1.00. Transaction cost, Ksh0.00.').party)
      .toMatchObject({ key: 'airtime:254712000001', name: 'Airtime for 0712000001' });
  });

  test('withdrawal is not spending and has a fee', () => {
    expect(tx('TLK4H7L2P9 Confirmed.on 19/12/26 at 3:45 PMWithdraw Ksh2,000.00 from 123456 - KAMAU PHONES TOWN New M-PESA balance is Ksh1.00. Transaction cost, Ksh29.00. Amount you can transact within the day is 498,000.00.'))
      .toMatchObject({ kind: 'withdrawal', direction: 'none', amount: 200000, fee: 2900, occurredAt: at('2026-12-19T15:45'),
        party: { kind: 'agent', name: 'Kamau Phones Town', detail: '123456' } });
  });
});

describe('money in', () => {
  test('from a person', () => {
    expect(tx('TLK4H7L2Q0 Confirmed.You have received Ksh1,000.00 from PETER OTIENO 0722000002 on 19/12/26 at 3:45 PM  New M-PESA balance is Ksh2,234.56. Separate personal and business funds.'))
      .toMatchObject({ kind: 'receive', direction: 'in', amount: 100000, fee: 0,
        party: { key: 'phone:254722000002', kind: 'person', name: 'Peter Otieno' } });
  });

  test('from a business with a short number', () => {
    expect(tx('Congratulations! TLK4H7L2Q1 confirmed.You have received Ksh45,000.00 from ACACIA BANK 300600 on 19/12/26 at 3:45 PM.New M-PESA balance is Ksh2,234.56.'))
      .toMatchObject({ code: 'TLK4H7L2Q1', party: { key: 'business:ACACIA BANK|300600', kind: 'business', name: 'Acacia Bank', detail: '300600' } });
  });

  test('cash deposit at an agent is a transfer', () => {
    expect(tx('TLK4H7L2Q2 Confirmed. On 19/12/26 at 3:45 PM Give Ksh5,000.00 cash to KAMAU PHONES TOWN New M-PESA balance is Ksh7,234.56.'))
      .toMatchObject({ kind: 'deposit', direction: 'none', amount: 500000, party: { kind: 'agent', name: 'Kamau Phones Town' } });
  });
});

describe('own accounts', () => {
  test('to M-Shwari', () => {
    expect(tx('TLK4H7L2R0 Confirmed.Ksh1,000.00 transferred to M-Shwari account on 19/12/26 at 3:45 PM. M-PESA balance is Ksh500.00 .New M-Shwari saving account balance is Ksh3,000.00. Transaction cost Ksh.0.00'))
      .toMatchObject({ kind: 'transfer', direction: 'none', amount: 100000, fee: 0, party: { key: 'own:M-SHWARI', name: 'M-Shwari' } });
  });

  test('from KCB M-PESA', () => {
    expect(tx('TLK4H7L2R1 Confirmed.Ksh1,000.00 transferred from KCB M-PESA account on 19/12/26 at 3:45 PM. New KCB M-PESA balance is Ksh1.00, new M-PESA balance is Ksh1,500.00.'))
      .toMatchObject({ kind: 'transfer', direction: 'none', party: { key: 'own:KCB M-PESA' } });
  });

  // Layout of a real Ziidi withdrawal, which has no "at" before the time.
  test('from Ziidi', () => {
    expect(tx('TLK4H7L2R2 Confirmed.You have received Ksh1,000.00 from ZIIDI on 19/12/26 3:45 PM. New M-PESA balance is Ksh1,500.00.  See all your balances now https://example.com.'))
      .toMatchObject({ kind: 'transfer', direction: 'none', amount: 100000, occurredAt: at('2026-12-19T15:45'), balance: 150000,
        party: { key: 'own:ZIIDI', kind: 'own', name: 'Ziidi', detail: null } });
  });

  // M-Pesa's wording for paying into Ziidi has not been seen yet, so any of its usual ones will do.
  test.each([
    ['Ksh1,000.00 sent to ZIIDI for account 0712000001 on 19/12/26 at 3:45 PM', 'Ziidi'],
    ['Ksh1,000.00 sent to Ziidi MMF on 19/12/26 at 3:45 PM', 'Ziidi'],
    ['Ksh1,000.00 sent to ZIDII 300600 on 19/12/26 3:45 PM', 'Ziidi'],
    ['Ksh1,000.00 paid to SAFARICOM ZIIDI MONEY MARKET FUND. on 19/12/26 at 3:45 PM', 'Ziidi'],
    ['You have invested Ksh. 1,000.00 in Ziidi on 19/12/26 at 3:45 PM', 'Ziidi'],
    ['You have transferred Ksh1,000.00 to your M-Shwari account on 19/12/26 at 3:45 PM', 'M-Shwari'],
    ['Ksh1,000.00 transferred from M-Shwari account on 19/12/26 at 3:45 PM', 'M-Shwari'],
    ['Ksh1,000.00 transferred to M-SHWARI LOCK SAVINGS account on 19/12/26 at 3:45 PM', 'M-Shwari'],
    ['You have received Ksh1,000.00 from M-SHWARI on 19/12/26 3:45 PM', 'M-Shwari'],
  ])('is not spending or income: %s', (text, name) => {
    expect(tx(`TLK4H7L2R3 Confirmed. ${text}. New M-PESA balance is Ksh500.00. Transaction cost, Ksh0.00.`))
      .toMatchObject({ kind: 'transfer', direction: 'none', amount: 100000, occurredAt: at('2026-12-19T15:45'),
        party: { key: `own:${name.toUpperCase()}`, kind: 'own', name } });
  });

  test.each([
    ['Ksh10.00 paid to ZIIDI BEAUTY SHOP. on 19/12/26 at 3:45 PM', 'till'],
    ['Ksh10.00 sent to ZIIDI 0712000001 on 19/12/26 at 3:45 PM', 'send'],
  ])('a shop or person with the same name still counts: %s', (text, kind) => {
    expect(tx(`TLK4H7L2R4 Confirmed. ${text}. New M-PESA balance is Ksh1.00.`)).toMatchObject({ kind, direction: 'out' });
  });

  test('an advert for Ziidi does not turn a payment into a transfer', () => {
    const advert = 'New M-PESA balance is Ksh1.00. Earn interest daily on Ziidi MMF, Dial *334#';
    expect(tx(`TLK4H7L2R5 Confirmed. Ksh10.00 sent to JANE WANJIKU 0712000001 on 19/12/26 at 3:45 PM. ${advert}`)).toMatchObject({ kind: 'send', direction: 'out' });
    expect(parse(`TLK4H7L2R6 Confirmed. Ksh700.00 moved in a layout nobody has seen on 19/12/26 at 3:45 PM. ${advert}`)).toEqual({ type: 'unrecognised' });
  });
});

describe('Fuliza', () => {
  test('the loan notice records only its access fee', () => {
    expect(tx('TLK4H7L2P0 Confirmed. Fuliza M-PESA amount is Ksh 300.00. Access Fee charged Ksh 3.00. Total Fuliza M-PESA outstanding amount is Ksh 303.00 due on 19/01/27. To check daily charges, Dial *334#OK Select Query Charges'))
      .toMatchObject({ code: 'TLK4H7L2P0', kind: 'fuliza', direction: 'none', amount: 30000, fee: 300, occurredAt: RECEIVED, party: null });
  });

  test.each(['fully', 'partially'])('%s repaying', (how) => {
    expect(tx(`TLK4H7L2S1 Confirmed. Ksh 303.00 from your M-PESA has been used to ${how} pay your outstanding Fuliza M-PESA. Available Fuliza M-PESA limit is Ksh 1,000.00. M-PESA balance is Ksh 697.00.`))
      .toMatchObject({ kind: 'fuliza_repayment', direction: 'none', amount: 30300, fee: 0, balance: 69700 });
  });
});

describe('reversals', () => {
  test('names the transaction it cancels', () => {
    expect(parse('TLK4H7L2T0 Confirmed. Reversal of transaction TLK4H7L2P0 has been successfully reversed  on 19/12/26  at 3:45 PM and Ksh1,500.00 is credited to your M-PESA account. New M-PESA account balance is Ksh2,734.56.'))
      .toEqual({ type: 'reversal', code: 'TLK4H7L2T0', reverses: 'TLK4H7L2P0', occurredAt: at('2026-12-19T15:45') });
  });

  test('short form', () => {
    expect(parse('TLK4H7L2T1 confirmed. Transaction TLK4H7L2P0 has been reversed. Your account balance is now Ksh1,500.00.'))
      .toMatchObject({ type: 'reversal', reverses: 'TLK4H7L2P0', occurredAt: RECEIVED });
  });
});

describe('everything else', () => {
  test.each([
    'Failed. You do not have enough money in your M-PESA account to send Ksh500.00. Your M-PESA balance is Ksh20.00.',
    'Dear customer, enjoy lower M-PESA rates this festive season.',
    'You have entered the wrong PIN. Please try again.',
    'TLK4H7L2U0 Confirmed.Your account balance was: M-PESA Account : Ksh1,234.00 on 19/12/26 at 3:45 PM. Transaction cost, Ksh0.00.',
  ])('ignores: %s', (body) => expect(parse(body)).toEqual({ type: 'ignored' }));

  test.each([
    'TLK4H7L2U1 Confirmed. Ksh700.00 moved in a layout nobody has seen on 19/12/26.',
    'TLK4H7L2U2 Confirmed. Something entirely new happened.',
    'Confirmed. Ksh700.00 sent somewhere without a code.',
  ])('flags for review: %s', (body) => expect(parse(body)).toEqual({ type: 'unrecognised' }));

  test('an impossible date falls back to when the message arrived', () => {
    expect(tx('TLK4H7L2U3 Confirmed. Ksh10.00 sent to JANE WANJIKU 0712000001 on 45/19/26 at 3:45 PM. New M-PESA balance is Ksh1.00. Transaction cost, Ksh0.00.').occurredAt).toBe(RECEIVED);
  });

  test('line breaks do not matter', () => {
    expect(tx('TLK4H7L2U4 Confirmed.\nKsh10.00 sent to JANE\nWANJIKU 0712000001 on 19/12/26 at 3:45 PM.\nNew M-PESA balance is Ksh1.00.')).toMatchObject({ amount: 1000, fee: 0 });
  });
});
