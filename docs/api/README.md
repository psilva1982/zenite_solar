# API

The contract is [`openapi.yaml`](../../packages/api-contract/openapi.yaml). It has every field and type.

| Method and route | Purpose |
|---|---|
| `POST /v1/sessions` | Log in |
| `GET /v1/sessions/current` | Session in use |
| `DELETE /v1/sessions/current` | Log out of this device |
| `PUT /v1/sessions/current/push-device` | Register the phone of this session to get [notices](notices.md) |
| `GET /v1/overview` | Home screen |
| `GET /v1/generation?period=&date=` | Energy of a `day`, `month`, `year` or `total` |
| `GET /v1/inverter` | Inverter measurements |
| `GET /v1/alerts?month=` | Alerts of a month |
| `GET /v1/settings`, `PUT /v1/settings` | Tariff and refresh interval |
| `GET /healthz` | 200 if the database answers, 503 otherwise. Has no session and is not in the contract |

Power is in kW and energy in kWh. Missing data is `null`, never zero. Instants of readings use the time
zone of the plant.

## Errors

Errors use `application/problem+json` (RFC 9457). The apps choose the message from `code`:

| `code` | HTTP | When |
|---|---|---|
| `invalid_credentials` | 401 | Wrong password or e-mail not allowed, without telling which |
| `session_expired` | 401 | No valid session, or Solarman refused the stored token |
| `invalid_request` | 400 | Outside the contract, or an invalid or future period |
| `not_found` | 404 | Unknown route or method |
| `origin_not_allowed` | 403 | Change requested by an unknown site |
| `too_many_attempts` | 429 | More than 5 logins per minute from the same address |
| `login_blocked` | 429 | 10 wrong passwords in an hour from the same address. `Retry-After` has the seconds left |
| `solarman_unavailable` | 502 | Solarman failed and there is nothing stored |
| `quota_exhausted` | 503 | Call limit reached and there is nothing stored |
| `internal_error` | 500 | Unexpected failure |

The cause of 5xx errors is only in the log, with the `request_id`.

## More

- [Authentication](authentication.md)
- [Database](database.md)
- [Notices](notices.md): when they go out, failures and how to see them
- [Quota and cache](../architecture/quota-and-cache.md), which explains `freshness`
