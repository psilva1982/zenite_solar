# Environment

Only the API has variables for now. They go in `apps/api/.env`, which Git ignores. Start from
[`.env.example`](../../apps/api/.env.example).

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `SOLARMAN_APP_ID` | yes | | Solarman credential |
| `SOLARMAN_APP_SECRET` | yes | | Solarman credential |
| `ALLOWED_EMAIL` | yes | | The only Solarman account that may log in |
| `DATABASE_URL` | yes | | PostgreSQL address. `compose.yaml` sets its own |
| `SOLARMAN_BASE_URL` | no | `https://globalapi.solarmanpv.com` | Solarman address |
| `SOLARMAN_STATION_ID` | no | first plant | For accounts with more than one plant |
| `SOLARMAN_DAILY_CALL_LIMIT` | no | `540` | Where the API stops calling Solarman each day |
| `INVERTER_NAME` | no | `null` | Name to show, because Solarman does not report the model |
| `CORS_ALLOWED_ORIGINS` | no | `http://localhost:8081` | Addresses of the web app, separated by commas |
| `COOKIE_SECURE` | no | `true` | `false` only for tests without HTTPS outside `localhost` |
| `HTTP_ADDR` | no | `:8080` | Where the API listens. Fixed in Docker |
| `LOG_LEVEL` | no | `info` | `debug`, `info`, `warn` or `error` |

The API does not start if a required variable is missing or if any is invalid. The message lists all the
problems, without the values.

`compose.yaml` also uses:

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `POSTGRES_PASSWORD` | yes | | Letters and digits only, because it is part of a URL |
| `API_BIND_ADDRESS` | no | `127.0.0.1` | Address of this computer where the API port is open |

The App ID, the App Secret and the database address must never go to the apps. Every `EXPO_PUBLIC_` variable
is public.
