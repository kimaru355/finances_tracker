# Finance Tracker

An Android app that records income and spending by reading M-Pesa messages on the phone. It asks what a
payment was for once per recipient, then remembers. Messages never leave the phone: release builds have
no internet permission.

## Run it

You need Node 22 or later, the Android SDK, and JDK 17. Reading SMS needs a development build, so Expo Go won't work.

```
npm install
npx expo run:android
```

If Gradle picks a newer JDK, point `JAVA_HOME` at JDK 17 first.

| Command | What it does |
|---|---|
| `npm test` | Tests the parser, storage, labels, bills, savings and reminders |
| `npm run typecheck` | Checks types |
| `npm run lint` | Checks the code for common mistakes |
| `npm run prebuild` | Regenerates `android/` after changing `app.json`, a plugin or native packages |

## Where things are

| Folder | Contents |
|---|---|
| `src/core` | Pure logic: message parsing, money, dates, schedules |
| `src/data` | The database: schema, SQL and the rules for labelling |
| `src/platform` | Android: SMS, notifications, background work |
| `src/app` | Screens, one file each |
| `src/ui` | Theme and shared components |
| `modules/mpesa-sms` | Kotlin: receives SMS, reads the inbox, shows the label notification |

`android/` is generated and not committed. Don't edit it by hand.

## Changing the logo or colours

The icons and the in-app logo are all drawn from `assets/logo.svg`. After replacing it, run `python scripts/make-icons.py`
(needs Pillow) and then `npm run prebuild`. Colours are in `src/ui/theme.ts`; the splash and notification colours are in `app.json`.

## When an M-Pesa message changes

1. Copy the message from **Settings, Messages to check**, and mask the names and numbers.
2. Add it to `tests/parse.test.ts` with what it should be read as.
3. Change or add a layout in `src/core/mpesa/layouts.ts` until `npm test` passes.

## Send a test message

Debug builds also accept messages from `6505551212`, because the emulator can only send from a number:

```
adb emu sms send 6505551212 "TLK4H7L2P0 Confirmed. Ksh500.00 sent to JANE WANJIKU 0712000001 on 26/12/26 at 3:45 PM. New M-PESA balance is Ksh900.00. Transaction cost, Ksh7.00."
```

A release build ignores that number unless it is built with `-PmpesaTestSender=6505551212`. Never publish such a build.
