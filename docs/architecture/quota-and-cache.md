# Quota and cache

Solarman limits the number of calls, so the API stores everything it fetches and only fetches again
when an app asks for data that expired, or for a [notice](#notices). Simultaneous requests for the same data share
one call.

| Data | Valid for, from 05:00 to 19:00 |
|---|---|
| Plant state and inverter | the interval chosen in the settings: 5, 10 or 15 minutes |
| Today's curve, energy of the open days | 15 minutes |
| Alerts | 30 minutes |

- From 19:00 to 05:00, the plant state is valid for 60 minutes. The rest is fetched only if there is a
  measurement newer than the last fetch.
- During the day, everything except the plant state and the alerts also waits for a new measurement.
- A day is closed when it was fetched after a measurement taken past its end. Closed days, months and
  years are never fetched again.
- Solarman may answer with success and no data by mistake. An answer without a period never erases what is
  stored. What was left out closes only when a second fetch confirms it, with these two conditions: it is at least 6
  hours after another one also made after the period ended, and the plant already reported 3 days after the period.
  Until then, the History can still get the value.

## Limits

With an app open all day, the API makes at most 494, 326 or 270 calls for intervals of 5, 10 and 15
minutes. `estimatedDailyCalls` returns this number, and `TestDailyBudget` simulates the whole day.
Logins, new attempts, older periods and notices come on top of it.

- **Daily limit:** the API stops at `SOLARMAN_DAILY_CALL_LIMIT` calls per day (UTC). Logins do not count, so
  that wrong passwords cannot stop the readings.
- **Wait after a failure:** 1, 2, 5 and then 15 minutes for each kind of data.

## Notices

A notice does not trust what is stored, which may be from the middle of the day. `AskDays` asks for the days of a month
that are not closed, even if they have not expired, and stores what came. `AskMonths` does the same for a past year.
A period left out is not stored until the plant reports 3 days after it: with the time of that reading, the History would
show the old value as new until the next measurement, which at night comes only in the morning.
A failure never returns old data. The [waits](#limits) after a failure still apply.

| Situation | Calls | Test |
|---|---|---|
| Notice of the day | About 2: the plant state and the days. One more while the month before is still open | |
| Summary of the month | The same, and one for each earlier year not stored yet | |
| A whole day with an app open, at 5 minutes, and the notice | At most 500 | `TestNoticesFitTheBudget` |
| Solarman down from 20:00 to 21:30 | At most 18, or 36 with the new attempt of each | `TestOutageEndsAtHalfPastNine` |
| Answers without today, from 20:00 to 21:30 | 21: 19 for the days and 2 for the state. Up to 40 if each try takes two requests | `TestIncompleteDailyNoticeIsTriedEachFiveMinutes`, for the 19 |
| Answers with days missing, on the morning of day 1 | 21 for the days | `TestIncompleteMonthlyNoticeIsTriedAFewTimes` |

A try asks only from the first day that is still open, so it is almost always one request. It takes two on a 31st whose
day 1 is still open, because Solarman accepts 30 days at a time, and in the first days of a month while one of the last
days of the month before is missing.

The worst days found in simulations, with an app open day and night, have no test: 532 calls on a day 1 whose days never
arrive, and 536, without the notice, on a 31st with a gap in the day 1. The gap only lasts until the 31st if the plant
reports before 06:00, because each reading starts its 6 hours again and the app makes one at midnight. With the first
measurement of the morning after 06:00, it closes by itself on day 5. The limit is 540. If it is reached, the notice
waits for the quota, which comes back at 21:00 in São Paulo.

## When Solarman fails

Each block of a response has its own `freshness`:

| Field | Meaning |
|---|---|
| `measuredAt` | When the collector measured it. `null` if Solarman does not tell |
| `fetchedAt` | When the API fetched it. `null` if it never did |
| `stale` | The data expired and could not be fetched again |
| `staleReason` | `solarman_unavailable` or `quota_exhausted` |

With stored data, the API answers 200 with `stale: true`. Without it, 502 or 503. The home screen only
fails without the plant state: a block that has nothing stored comes empty, with `stale: true`. This
happens every new day during an outage. Totals have their own freshness, because they are incomplete when
a part of them is missing. The cause of each failed fetch is in the log. An old measurement caused by an offline collector is not `stale`: it shows
in the plant `status` as `no_data`.
