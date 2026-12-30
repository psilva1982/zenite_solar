# Notices

The API writes the notices of the Android app and sends them through the push service of Expo. What the owner has to
prepare for that is in [Preparing the notices](../apps/notices-setup.md).

| | Day | Month | Access |
|---|---|---|---|
| What it says | Production of today, against the average of the 30 days before | Production of the month that ended, against the same month of the earlier years | "Entre de novo no Zênite": the session of that phone ended |
| May go out | From 20:00 to midnight | On day 1, from 7:00 to midnight | From 20:00 to midnight |
| While the numbers are incomplete | Tries every 5 minutes, until 21:30 | Tries every 15 minutes, until 12:00 | |
| Waits for a phone that is off | Until midnight | 3 days | Until midnight |

- The times are in the time zone of the plant. From when it has its port, the API looks every minute for what should have
  gone out and did not. Each search has 2 minutes to finish.
- The numbers are the ones of the History. A day or month without data, or with 0, stays out of the averages.
- They are [read again from Solarman](../architecture/quota-and-cache.md#notices), if a phone has a valid session: what
  was stored may not be the whole day. A day left out of the answer is not stored, so the app still asks for it.
- A notice counts as sent when Expo accepts the request, unless it says that no phone has the app any more. It is not
  sent again, and a phone registered later gets the next one.

## When something fails

| What happens | What the phone gets |
|---|---|
| Solarman is down, the quota is over, or today is not in the answer | Nothing until 21:30. Then "Sem a produção de hoje", with "Não consegui ler os dados da Solarman", the same text for the three |
| The same for the month, or days that may still come are missing | Nothing until 12:00. Then the total with how many days are missing, or "Sem o resumo de …" with that same text |
| Only the comparison could not be read | Nothing until the same limits. Then only the number, never an average with a part of the days or years |
| The collector stopped during the day or the month | The number up to that time, "Hoje, até 12:10: 4,1 kWh", without a comparison |
| The collector was already silent before | "Sem a produção de hoje" or "Sem o resumo de …", with "O coletor não envia dados desde", the date and the time |
| Days of the month without production | The total and how many days, without a comparison |
| Expo does not answer, or refuses the request | The same text, tried again after 1, 2, 5 and then every 15 minutes, without reading Solarman again. After midnight, it is lost |
| The API is stopped at 20:00 | The notice when it comes back. After midnight, the one of the day before is lost |
| The API stops between sending and recording | The notice twice. The second replaces the first on the screen, because of the same `tag`, but only if the app is not open |

A failure in one notice does not stop the others, nor the API. When the API stops, it waits for the notice being sent,
within the same 10 seconds as the requests.

## Phones and sessions

- The app calls `PUT /v1/sessions/current/push-device` each time it opens with a session, if the notices are
  allowed on the phone. Each session has one phone.
- Logging out removes the phone. See the [limit without network](../apps/state-and-session.md#notices).
- When a session [ends by itself](authentication.md#sessions), its phone gets no more numbers. At 20:00 it gets the
  access notice, only once, and is removed. The next login registers it again.
- Solarman may refuse the stored token while a notice is written. Then all sessions end, as in a request.

## Receipts

Expo may accept a message and fail to deliver it to Firebase. The API asks for the result 15 minutes later, and Expo
keeps it for 24 hours. `DeviceNotRegistered` removes the phone. Any other code [goes to the log](#see-what-went-out).

## See what went out

```sh
docker compose exec db psql -U zenite -c \
  'SELECT kind, period, title, sent_at FROM notices ORDER BY sent_at DESC LIMIT 10'
```

On the server, replace `docker compose exec db` with `sudo docker exec zenite-production-zenite-db-1`. The access
notice is not there, only in the [log](../deployment/operations.md#read-the-logs):

| Message | Meaning |
|---|---|
| `notice sent` | `kind`, how many `phones`, and how many messages Expo `accepted` |
| `the push service refused a message` | The code is in `problem`: see [the solutions](../apps/notices-setup.md#problems). A receipt has `sent_at`, not `kind`. With `malformed_ticket`, the answer of Expo made no sense, and the notice is not sent again |
| `Looking for notices failed` | Expo or the database, with the error. The database is tried again in the next minute, and Expo [after a wait](#when-something-fails) |
| `the access to Solarman ended, and so does every session` | Log in again in the app |

An incomplete answer of Solarman leaves nothing in the log. The push token never goes to the log: whoever has it can
send notices to the phone. Do not copy it from the table `push_devices`.

## Seen on a phone

On 2026-12-30, on Android 12, two test messages sent by hand through Expo arrived in about 2 seconds, one with the app in
the background and one with it open. The type, the color and the accents were right, and a tap opened the period of each.

On an emulator with Android 16 and the release build, the question appeared once, right after the login, and an app
refused once was not asked again. The tap was simulated with the data that Firebase gives. After Android recreated the
app that a notice had opened, the icon and the recent apps opened Início, and a new notice opened its own day. Without
`with-notice-opened-once`, they opened the old day. Not seen yet: the notice of 20:00 and the one of day 1.
