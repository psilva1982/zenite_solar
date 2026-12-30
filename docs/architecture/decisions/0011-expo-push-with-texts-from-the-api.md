# 0011: Expo push, with the texts written by the API

Accepted on 2026-12-30.

## Context

Android shows a notice with the app closed, when no code of ours runs on the phone. Until now the texts in
Portuguese were in TypeScript, on the side of the apps, and the API only answered with data.

## Decision

The API sends the notices through the push service of Expo, with plain HTTP, and the app uses `expo-notifications`. The
API writes the title and the body, in Portuguese. The only data that goes along is the period and the date, for a tap
to open them in the History.

## Alternatives

- **Send only data, and let the app write the text:** the texts would stay in one place. But the app would have to run
  in the background for each notice, and Android may delay or refuse that to save battery.
- **Firebase directly:** one service less on the way. But the API would keep the key of the service account, one more
  secret on the server, and iOS would need another path one day.

## Consequences

- The format of the numbers exists in Go and in TypeScript, and no test compares the two: `TestNoticeEnergyMatchesTheApp`
  has a copy of what the app shows. When `formatEnergy` changes, change `notice_text.go` and that test too.
- Changing a text needs a release of the API, and not a new installation of the app.
- The production of the house passes through the servers of Expo and Google.
- Whoever has the push token of a phone can send notices to it. It stays only in the database. Expo repeats it in the
  messages of its errors, so the API only reads their codes.
- Expo and Firebase need [accounts and a key](../../apps/notices-setup.md), which only the owner can create.
