# Finance tracker: design

Status: approved in conversation on 26 Dec 2026. Source: "Finance tracker app: project proposal" (25 Dec 2026).
Covers phases 1 to 3 of the proposal. The closed test, privacy policy hosting and Play submission follow.

## Intent

An Android app that tracks income and spending by reading M-Pesa and bank messages on the phone, asks what a
payment was for once per recipient, then remembers. The point is to remove the typing that makes
people give up on trackers. First users: the developer and a few testers, then Google Play.

## Goals

- At least 98% of supported messages parse correctly.
- A saved recipient never prompts again unless the user asks.
- No raw SMS leaves the phone: release builds have no internet permission and Android backup is off.
- Bills and planned savings remind the user until dealt with.

Not goals: moving or holding money, lending, selling data. Later: more banks, backup and sync, iPhone.

## Behaviour

**Onboarding.** Explain privacy, then choose auto or manual, then what to do with past messages:
1. Start fresh (default): only messages from now on.
2. Import this month.
3. Import everything.
Then ask for SMS and notification access, then optional expected income. Declining SMS means manual mode.

**Past messages.** Imported transactions never notify, and only airtime and bundles are labelled automatically. The user may:
- label them one at a time;
- when labelling a recipient or sender, tick "also label N past transactions";
- choose from the list of already labelled recipients and senders, and apply their labels to past ones.
An import can also be run later from Settings.

**New messages.** Known recipient: file it. Unknown: notification with the two most-used purposes and
a text field; tapping opens the full list. Unknown senders wait in the app without a notification.

**Recipient rules.** Always use a purpose, ask every time, or "my own account" (a transfer).
A single record can be changed without touching the rule.

**What counts**
| Message | Counted as |
|---|---|
| Send, till, paybill, airtime | Spending |
| Receive | Income |
| Fees, Fuliza access fee | Fees, shown separately from spending |
| Ziidi, M-Shwari, KCB M-Pesa, own accounts, agent deposit, Fuliza loan and repayment | Neither |
| Withdrawal | Neither: it is still the user's cash. Home shows how much is not yet recorded as cash spending |
| Reversal | Cancels the original, whichever arrives first |

Duplicates are detected by transaction code and kind, because a Fuliza notice repeats the payment's code.
Airtime, data bundles and Safaricom offers are filed under Airtime/Bundles without asking, unless the user chose something else.

Bank messages name the business behind a shared paybill, add card payments, and show which transfers are between the user's
own accounts. They are matched to M-Pesa by its code, and PesaLink reports by amount, account and time.

Paybills are matched on business and account together. M-Pesa messages give the business *name*, not
its number, so the name is what is matched.
Confirmed messages that match no pattern are listed for review. Raw text is stored only for those.

**Bills**: amount, due date, weekly/monthly/yearly/once, paid or unpaid. Remind the day before, on the
day, then daily until paid. **Savings**: entries, optionally on a schedule with reminders.
**Expected income**: optional, weekly, fortnightly or monthly.

## Approaches considered

1. **Expo + TypeScript parser + small Kotlin module (chosen).** Parsing rules are easy to update and test.
   Slight start-up delay when a message arrives while the app is closed.
2. Parser in Kotlin: faster in the background, harder for a web developer to maintain.
3. Bare React Native CLI: same result with more native upkeep.

## Constraints

Money is stored as whole cents. Message times are Kenyan (UTC+3). The database sits behind a small
interface so the same SQL is tested in Node.
