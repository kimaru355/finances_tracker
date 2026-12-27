# Finance Tracker

An Android app that records income and spending by reading M-Pesa and bank messages on the phone. It asks
what a payment was for once per recipient, then remembers. Messages never leave the phone: release builds have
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
| `site` | The download page at finance-tracker.pcstack.top |

`android/` is generated and not committed. Don't edit it by hand.

## Changing the logo or colours

The icons and the in-app logo are all drawn from `assets/logo.svg`. After replacing it, run `python scripts/make-icons.py`
(needs Pillow) and then `npm run prebuild`. Colours are in `src/ui/theme.ts`; the splash and notification colours are in `app.json`.

## When an M-Pesa message changes

1. Copy the message from **Settings, Messages to check**, and mask the names and numbers.
2. Add it to `tests/parse.test.ts` with what it should be read as.
3. Change or add a layout in `src/core/mpesa/layouts.ts` until `npm test` passes.

Messages already waiting in **Messages to check** are read again the next time the updated app starts.
Ziidi and M-Shwari count as the user's own savings; their names are in `savingsAccount` in `src/core/mpesa/party.ts`.

## Banks

Messages are read from KCB, I&M Bank, LOOP, Equity Bank, Co-op Bank, Access Bank, NBK, Skyline Sacco and PesaLink. They do two things:

- **Say who was behind an M-Pesa transaction.** "Lipa na KCB 7000001" becomes the business KCB names. The two messages are
  matched by M-Pesa code, in either order, and the label stays with the paybill account.
- **Report money in the user's own bank account**, such as card payments. A move between the user's own bank and M-Pesa,
  or between two of their banks by PesaLink, counts as neither income nor spending.

Layouts are in `src/core/bank/layouts.ts`, and matching is in `src/data/bank.ts`. To add a bank, add its sender name both
there and in `MpesaMessages.kt`. One-time codes, adverts and declined payments are dropped. A card payment in another
currency goes to **Messages to check**, because the message doesn't give the amount in shillings.

Some layouts come from the public samples in [sms-transaction-parser](https://github.com/peteretelej/sms-transaction-parser)
and [Aurel's plugins](https://github.com/aurelwallet/plugins), not from messages seen on a phone.

## Install on a phone

The current version is at https://finance-tracker.pcstack.top.

Google Play Protect blocks apps that read SMS when the APK is opened from a browser, chat or file manager
([Google's guidance](https://developers.google.com/android/play-protect/warning-dev-guidance)). Install over USB instead:

```
adb install -r android/app/build/outputs/apk/release/app-release.apk
```

## Release a version

Release builds are signed with a key kept outside the project, in `keystores/finance-tracker` in your home folder
(or the folder named by `FINANCE_TRACKER_KEYS`): `release.keystore`, and `keystore.properties` with its passwords.
**Back both up somewhere safe.** Android refuses an update signed with another key, so without them everyone would have to
uninstall the app and lose their records. Without the key a release build is signed with the debug key, and can't be published.

1. Raise `version` in `app.json` and `package.json`, and `versionCode` in `app.json` (1.2.3 is 10203).
2. Run `npm run prebuild`, then build for phones:

   ```
   android/gradlew -p android :app:assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
   ```

3. Run `node scripts/build-site.mjs`. It checks the APK's version, signature and permissions, and makes `site/dist`.
4. Copy it to the server. Earlier APKs stop being served:

   ```
   tar -cf - -C site/dist . | ssh vps 'cd /srv/finance-tracker && rm -rf new && mkdir new && tar -xf - -C new && rsync -a --delete new/ site/ && rm -rf new'
   ```

`site/k8s.yaml` runs the page on the server. It only needs applying once: `ssh vps kubectl apply -f - < site/k8s.yaml`.

## Send a test message

Debug builds also accept messages from `6505551212`, because the emulator can only send from a number:

```
adb emu sms send 6505551212 "TLK4H7L2P0 Confirmed. Ksh500.00 sent to JANE WANJIKU 0712000001 on 26/12/26 at 3:45 PM. New M-PESA balance is Ksh900.00. Transaction cost, Ksh7.00."
```

A release build ignores that number unless it is built with `-PmpesaTestSender=6505551212`. Never publish such a build.
