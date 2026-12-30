# Quota and cache

Solarman limits the number of calls, so the API stores everything it fetches and only fetches again
when an app asks for data that expired. Simultaneous requests for the same data share one call.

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
  stored. The gap closes only 3 days after the period, and after a second fetch 6 hours later confirms it.

## Limits

With an app open all day, the API makes at most 494, 326 or 270 calls for intervals of 5, 10 and 15
minutes. `estimatedDailyCalls` returns this number, and `TestDailyBudget` simulates the whole day.
Logins, new attempts and older periods come on top of it.

- **Daily limit:** the API stops at `SOLARMAN_DAILY_CALL_LIMIT` calls per day (UTC). Logins do not count, so
  that wrong passwords cannot stop the readings.
- **Wait after a failure:** 1, 2, 5 and then 15 minutes for each kind of data.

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
