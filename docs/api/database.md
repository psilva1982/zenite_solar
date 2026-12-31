# Database

PostgreSQL 18. Only the API accesses it.

| Table | Content |
|---|---|
| `solarman_account` | Single row: e-mail, Solarman token and its expiration |
| `sessions` | Hash of the token, creation and expiration |
| `settings` | Single row: tariff, 0.95 by default, and refresh interval, 5 minutes by default |
| `plant` | Single row: Solarman id, name, capacity, time zone, coordinates and start of operation |
| `devices` | Id, serial number and type |
| `generation` | Energy per day, month or year, and whether the period is closed |
| `power_curves`, `power_samples` | Power curve of each day |
| `snapshots` | Last response of each kind as JSON, in the format of the domain. Alerts are kept per month |
| `solarman_calls` | Number of calls per day (UTC) |
| `push_devices` | Phone of each session: push token, hash of the session and when it registered. It stays when the session ends by itself |
| `notices` | [Notices that went out](notices.md#see-what-went-out): kind, day or month, title and time |
| `push_tickets` | Messages that Expo accepted and whose [receipt](notices.md#receipts) was not read yet |

The columns are in `apps/api/internal/adapter/postgres/migrations`.

## Changing the schema

1. Add a migration to that directory. Never edit one that was already applied.
2. Change the queries in `internal/adapter/postgres/queries`.
3. Run `pnpm generate`.

`migrate` applies what is missing. Docker Compose runs it before the API starts.

Each migration must work with the previous version of the code. Going back to an earlier version
[does not undo it](../deployment/operations.md#go-back-to-an-earlier-version), and the previous version still answers
while it runs. To remove or rename a column, first release the code that no longer uses it.

## Changing the plant or the inverter

The first login stores the plant and its devices, and the history belongs to them. Later logins only look
for the inverter if it was not found before. After changing
`SOLARMAN_STATION_ID` or replacing the inverter, delete the stored readings and log in again:

```sh
docker compose exec db psql -U zenite -c \
  'TRUNCATE plant, devices, generation, power_curves, power_samples, snapshots'
```

On the server, replace `docker compose exec db` with `sudo docker exec zenite-production-zenite-db-1`. The API fetches
the history again from Solarman as the apps ask for it. Settings are kept.
