# 0010: Pending notices, looked for every minute, with a record in PostgreSQL

Accepted on 2026-12-30.

## Context

Two notices must go out at a fixed time: the production of the day at 20:00, and the summary of the month on day 1 at
7:00. Until now the API only worked when an app asked. At those times the API may be restarting, and Solarman or Expo
may be failing. A lost notice looks like a day without problems.

## Decision

Every minute, a routine inside the API looks for the notices that should have gone out and are not in the table
`notices`. It reads the numbers, sends, and only then records. It does not depend on running at 20:00: any minute until
midnight does the same. Memory only has what can be lost, such as a text that waits for Expo.

## Alternatives

- **A cron library in the API, such as `robfig/cron`:** the shortest code, but the time passes if the API is down at
  20:00, and trying again would still be up to us.
- **asynq, with Redis:** queue, new attempts and a panel come ready. It is one more service on the server for two
  notices, and its scheduler uses the same cron, so it misses the time in the same way.

## Consequences

- A restart, or a failure of Solarman or Expo, only delays the notice if it ends in time. With the API stopped or Expo
  failing until midnight, the notice is lost. With Solarman failing until 21:30, or until 12:00 for the month, the text
  of the failure goes out, and the numbers are never sent.
- What is pending is a rule of ours, with tests that run whole evenings on a fake clock.
- If the API stops between sending and recording, the notice goes out twice. The second replaces the first on the
  phone only if the app is not open.
- Only one API may use each database. Two would send the same notice at the same time.
- The API now spends calls of the [quota](../quota-and-cache.md#notices) with no app open.
- There is no panel: the table and the log [tell what went out](../../api/notices.md#see-what-went-out).
