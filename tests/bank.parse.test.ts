import { describe, expect, test } from 'vitest';
import { bankOf, parseBank } from '../src/core/bank/parse';
import { at } from './helpers';

const NOW = at('2026-12-05T10:00');
const read = (sender: string, body: string) => parseBank(bankOf(sender)!, body, NOW);

test('banks are told by the exact sender name', () => {
  expect(bankOf('IANDMBANK')).toBe('I&M Bank');
  expect(bankOf('Equity Bank')).toBe('Equity Bank');
  expect(bankOf('CoopBank')).toBe('Co-op Bank');
  for (const other of ['MPESA', '+254712000001', 'KCBInfo', 'LOOP_info', 'IMBANK-News', undefined]) expect(bankOf(other)).toBeNull();
});

describe('who was behind an M-Pesa payment', () => {
  test.each([
    ['KCB', 'Ksh 340.00 sent to KCB account ACACIA STORES 7000001 has been received on 01/12/2026 at 07:12 PM. M-PESA Ref TK1B70AAA1. To reverse this transaction, SMS this message to 16120.', 'TK1B70AAA1', 'Acacia Stores', '7000001'],
    ['KCB', 'Confirmed Ksh 610.00 received in A/C ACACIAPIZZALIMITED 7000002 on 02/12/2026 07:13 PM. M-PESA Ref TK1B70AAA2. To reverse, forward this SMS to 16120', 'TK1B70AAA2', 'Acaciapizzalimited', '7000002'],
    ['KCB', 'KES 16000.00 received in a/c JANE WANJIKU 135***0001 on 02/12/2026 07:14 PM. M-PESA Ref TK1B70AAA3. To reverse, forward this SMS to 16120', 'TK1B70AAA3', 'Jane Wanjiku', '135***0001'],
    ['KCB', 'Confirmed. Your M-PESA transaction TK1B70AAA4 of Ksh 1000.00 to Acacia Spa for account Jane on 02/12/2026 at 07:15 PM has been received. Dial *522# to pay your bills.', 'TK1B70AAA4', 'Acacia Spa', 'Jane'],
    ['IANDMBANK', 'KES 10,420.00 paid to ACACIA PHARMACY (Acc 100001) on 04/12/26 at 10:29 PM Ref: TK1B70AAA5. Enquiries, call 0719000000.', 'TK1B70AAA5', 'Acacia Pharmacy', '100001'],
    ['Equity Bank', 'Confirmed, Bill payment to ACACIA SACCO of KES. 510.00 for account 700003 and Ref. TK1B70AAA6 on 06-11-2026 at 17:16.Thank you.', 'TK1B70AAA6', 'Acacia Sacco', '700003'],
    ['Equity Bank', 'Confirmed. Payment of KES. 2,100.00 to PETER OTIENO Till No. 0700000004 has been received. Ref. TK1B70AAA7 on 06-11-2026 at 17:17. Thank you.', 'TK1B70AAA7', 'Peter Otieno', '0700000004'],
    ['AccessBank', 'Your Transaction TK1B70AAA8 of Ksh 180 to ACACIA SHOP for account 800000-200000 on Oct 28 2026 11:18AM has been successfully received .Thank you.', 'TK1B70AAA8', 'Acacia Shop', '800000-200000'],
    ['NBK', 'Dear JANE, Your transaction of Ksh. 910.00 to PETER OTIENO Account ****0005 has been received with M-Pesa Ref Number TK1B70AAA9. 29/11/26 14:19:05.', 'TK1B70AAA9', 'Peter Otieno', '****0005'],
    ['CoopBank', 'Dear JANE WANJIKU, you have sent Ksh. 1250.0 to ACACIA MEDICAL CENTRE for on 10/24/2026 at 16:20:05. MPESA Ref. TK1B70AAB1.', 'TK1B70AAB1', 'Acacia Medical Centre', null],
    ['CoopBank', 'Dear JANE WANJIKU, you have sent Ksh. 1260.0 to ACACIA T/A ACACIA STORES LTD for 1000001 on 11/19/2026 at 17:28:54. MPESA Ref. TK1B70AAB2.', 'TK1B70AAB2', 'Acacia T/A Acacia Stores LTD', '1000001'],
    ['CoopBank', 'Dear JANE WANJIKU, you have sent Ksh. 500.0 to FORTUNE FOR ROE 01100******002 on 12/05/2026 at 09:00:00. MPESA Ref. TK1B70AAB3. Dial *667# for more.', 'TK1B70AAB3', 'Fortune For Roe', '01100******002'],
    ['SKYLINE', 'Dear Customer,Payment Received by ACACIA CHEMIST of KES.480.00 for A/C 000006 and Ref: TK1B70AAB4 on 02/11/2026 18:21:05 PM', 'TK1B70AAB4', 'Acacia Chemist', '000006'],
  ])('%s: %s', (sender, body, code, name, detail) => {
    expect(read(sender, body)).toMatchObject({ type: 'other-side', direction: 'out', code, party: { name, detail } });
  });

  test.each([
    ['IANDMBANK', 'You have received KES 1,600.00 from PETER OTIENO - KES ACC. Transaction Ref ID: 5706AAAA5712. Mpesa Ref ID: TK1B70BBB1. Bank to Mpesa Ni Sare Kabisa with I&M Bank.', 'TK1B70BBB1'],
    ['Equity Bank', 'PETER OTIENO has sent KShs. 510.0 to your MPESA. The MPESA receipt number is TK1B70BBB2 and transaction reference is EQU000000001.', 'TK1B70BBB2'],
    ['KCB', 'You have received KES 22222.0 from PETER OTIENO. M-PESA Ref TK1B70BBB3. Transaction Ref No KD5M9Q2XZC', 'TK1B70BBB3'],
  ])('%s names the sender: %s', (sender, body, code) => {
    expect(read(sender, body)).toMatchObject({ type: 'other-side', direction: 'in', code, party: { name: 'Peter Otieno' } });
  });
});

describe('money moving in the user’s own bank accounts', () => {
  test('a card payment, with its currency charge as the fee', () => {
    expect(read('LOOP', 'JANE, Online transaction of KES.640.00 has been approved on your card ending **0001 at UBER * EATS PENDING. Forex Adjustment, KES.22.40 on 04/12/2026 13:42:05. If it\'s not yours, please call Loop 0730 000000 urgently.')).toMatchObject({
      type: 'movement', kind: 'card', direction: 'out', amount: 64_000, fee: 2_240, party: { key: 'card:UBER EATS', name: 'Uber Eats' }, occurredAt: at('2026-12-04T13:42'),
    });
    expect(read('LOOP', 'JANE, Online transaction of KES.2468.00 has been approved on your card ending **0001 at PWL*Glovo on 04/12/2026 20:10:05.')).toMatchObject({ amount: 246_800, fee: 0, party: { name: 'Glovo' } });
    expect(read('KCB', 'KES 1,234.55 transaction made on KCB card ending 0001 at ACACIA MART on 4/12/26.')).toMatchObject({ kind: 'card', amount: 123_455, party: { name: 'Acacia Mart' } });
    expect(read('Equity Bank', 'CONFIRMED. KES 1 100.00, Auth for card 4000..0000 at Netflix.com on 2026-12-04 22:18:32 Ref:600000000002.For any queries, contact 0763000000.')).toMatchObject({ kind: 'card', amount: 110_000, occurredAt: at('2026-12-04T22:18') });
  });

  test('a card payment in another currency is left for the user, since the shillings are not known', () => {
    expect(read('LOOP', 'JANE, Online transaction of EUR.7.10 has been approved on your card ending **0001 at ACACIA HOST* HOLD ONLY on 04/12/2026 09:24:05.').type).toBe('unrecognised');
  });

  test('a declined payment and a card check for nothing are ignored', () => {
    expect(read('LOOP', 'JANE, your Online transaction of KES 80.00, inclusive of forex adjustment of KES 2.80, has been Declined on your card ending **0001 at UBER due to insufficient funds on 04/12/2026 09:22:05.').type).toBe('ignored');
    expect(read('LOOP', 'JANE, Online transaction of USD.0.00 has been approved on your card ending **0001 at UBER on 04/12/2026 09:23:05.').type).toBe('ignored');
  });

  test.each([
    ['IANDMBANK', 'Bank to M-PESA transfer of KES 18,000.00 to 254712000001 - JANE WANJIKU successfully processed. Transaction Ref ID: 5906AAAA7488. M-PESA Ref ID: TK1B70CCC1.', 'out', 1_800_000, 0, 'TK1B70CCC1'],
    ['LOOP', 'JANE, your M-Pesa transfer of KES 200.00 to 254712000001 has been successfully processed. Fee charged is KES.6.25. LOOP Ref NHEMAAAAAAAA, M-Pesa Ref TK1B70CCC2 on 04/12/2026 09:25:05.', 'out', 20_000, 625, 'TK1B70CCC2'],
    ['LOOP', 'You have successfully credited your Payment account with KES 4,400.00 via M-Pesa from 254712000001 on 04/12/2026 20:11:05. Fee charged is KES.0.00. LOOP Ref NHE3AAAAAAAA,M-Pesa Ref TK1B70CCC3.', 'in', 440_000, 0, 'TK1B70CCC3'],
    ['KCB', 'KD5M9Q2XZC completed.KES 12,345.00 sent to M-PESA 254712000001 on 04/12/2026 at 3:29 PM.Transaction cost KES 55.50 Incl. Tax Amount KES 5.50.', 'out', 1_234_500, 5_550, 'KD5M9Q2XZC'],
  ])('%s to or from M-Pesa: %s', (sender, body, direction, amount, fee, code) => {
    expect(read(sender, body)).toMatchObject({ type: 'movement', kind: 'bank', direction, amount, fee, code, party: { key: 'phone:254712000001' } });
  });

  test('LOOP’s shorter note of money from M-Pesa', () => {
    expect(read('LOOP', 'KES 50.00 received from M-PESA on 04/12/2026 09:21:05. M-PESA Ref TK1B70CCC4. LOOP Ref NHEMAAAAAAAB.')).toMatchObject({ direction: 'in', amount: 5_000, code: 'TK1B70CCC4', party: null });
  });

  test.each([
    ['KCB', 'KES 41,300.00 SEND TO PESALINK from 131****001 to - PETER OTIENO 019****771 on 2026-12-04 02:14:05 PM. Cost KES 20.00 incl. Tax.', 'out', 2_000, 'Peter Otieno'],
    ['KCB', '0001000220260831999876ab12cd34 Completed. Your SEND TO PESALINK request of KES 41,300.00 from 220****456 to 019****771 - PETER OTIENO at 2026-12-04 02:14:05 PM has been processed successfully. Transaction cost KES 20.00 Incl. Tax Amount KES 3.00.', 'out', 2_000, 'Peter Otieno'],
    ['IANDMBANK', 'Dear Customer,You have received KES 41300 via PesaLink into Acc 01900000004771 Tran Ref 00010057AAAAAAAAAAAA. For enquiry,call 020 3221000. IM Bank.', 'in', 0, undefined],
    ['PESALINK', 'KES 41,300 sent to PETER OTIENO A/C ****4771. TUMA DIRECT na Pesalink.', 'out', 0, 'Peter Otieno'],
    ['PESALINK', 'KES 41,300 received from PETER OTIENO into A/C ****4771. TUMA DIRECT na Pesalink.', 'in', 0, 'Peter Otieno'],
  ])('%s by PesaLink: %s', (sender, body, direction, fee, name) => {
    const result = read(sender, body);
    expect(result).toMatchObject({ type: 'movement', kind: 'bank', direction, amount: 4_130_000, fee, pesalinkTo: '771' });
    expect(result.type === 'movement' && result.party?.name).toBe(name);
  });

  test('salary and other credits to a KCB account', () => {
    expect(read('KCB', 'Your KCB account XXXX0001 has been credited with KES 123,456.00-Salary Payment. KCB Channel: 001. Time: 09:30 AM. Date: 04/12/2026.')).toMatchObject({ direction: 'in', amount: 12_345_600, party: { name: 'Salary Payment' } });
    expect(read('KCB', 'PT8N2W4R6Y1K3M5Q7 Confirmed! You have received KES 55,555.00 from PETER OTIENO - 220****456 at 2026-12-04 01:52:29 PM via KCB.')).toMatchObject({ direction: 'in', amount: 5_555_500, party: { name: 'Peter Otieno' } });
  });
});

describe('what must never be kept', () => {
  test.each([
    ['LOOP', 'JANE, your OTP is 123456 for the transaction of KES 1,000.00 at Glovo on your card ending *0001. If it\'s not yours, please call LOOP urgently.'],
    ['KCB', 'KCB Activation code: 1234. Valid for only 90s. KCB will NEVER call to ask for this code. KES 100 sent.'],
    ['IANDMBANK', 'Dear Customer, effective 27th Nov 2026, transaction charges for payments will be revised to KES 30 plus excise duty across all channels.'],
    ['IANDMBANK', 'Dear Customer, never share your PIN. KES 500 paid out in prizes.'],
    ['KCB', 'Dear customer, your KCB M-PESA loan of Ksh 1,000.00 is due on 20/11/2026.'],
    ['IANDMBANK', 'Dear Customer, all our branches will be closed tomorrow.'],
  ])('%s: %s', (sender, body) => expect(read(sender, body).type).toBe('ignored'));

  test('but a completed payment in a new wording is set aside to check', () => {
    expect(read('IANDMBANK', 'Your account has been debited KES 700.00 at ACACIA ATM on 04/12/2026.').type).toBe('unrecognised');
  });
});
