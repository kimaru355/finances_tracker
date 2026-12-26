# Finance tracker implementation plan

**Goal:** a working Android app covering phases 1 to 3 of the proposal.
**Architecture:** `src/core` is pure logic, `src/data` is SQL behind a `Db` interface, `src/platform` touches
Android, `app/` holds screens. `modules/mpesa-sms` is the Kotlin module; it hands messages to a headless JS task.
**Stack:** Expo SDK 58, TypeScript, expo-router, expo-sqlite, expo-notifications, Vitest with node:sqlite.
**Spec:** `docs/superpowers/specs/2026-12-26-finance-tracker-design.md`

## Global constraints
- Money in integer cents. No network code. No INTERNET permission in release. `allowBackup` false.
- `src/core` and `src/data` never import React Native.
- Tests are written before the logic they cover. Sample messages use invented names and masked numbers.

## Review focus
1. Fuliza notice sharing a payment's code must not be dropped as a duplicate.
2. Reversal arriving before, or without, its original must not break totals.
3. A bill due on the 31st must return to the 31st after February.
4. A deleted transaction must not come back on the next inbox scan.
5. The same message delivered live and then found by the scan must count once.

## Tasks
- [x] 1. Scaffold Expo, Vitest, TypeScript. Done when `npm test` and `npm run typecheck` run.
- [x] 2. `core/money`, `core/mpesa/parse`: `parseMpesa(body, receivedAt): ParseResult`.
- [x] 3. `data/schema`, purposes, parties, rules, `ingest(db, messages, {imported})`, labelling, past labels.
- [x] 4. `core/schedule`, bills, savings, reminders, monthly summary.
- [x] 5. Kotlin module: receiver, inbox reader, label notification, headless service.
- [x] 6. Screens: onboarding, home, transactions, plan, settings, label, recipients, purposes, unread, import.
- [x] 7. Build the APK, run on the emulator, send test messages, check the release manifest.
- [x] 8. Restyle around `assets/logo.svg`: colours, icons, splash, logo on Home and onboarding.

## Before publishing
- Check the parser against real M-Pesa messages, with names and numbers masked. The 98% target is unproven until then.
- Sign with a release key. Builds are signed with the debug key for now.
- Privacy policy page, Play's SMS declaration form and the closed test.
