# Environment

## API

They go in `apps/api/.env`, which Git ignores. Start from [`.env.example`](../../apps/api/.env.example).

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `SOLARMAN_APP_ID` | yes | | Solarman credential |
| `SOLARMAN_APP_SECRET` | yes | | Solarman credential |
| `ALLOWED_EMAIL` | yes | | The only Solarman account that may log in |
| `DATABASE_URL` | yes | | PostgreSQL address. `compose.yaml` sets its own |
| `SOLARMAN_BASE_URL` | no | `https://globalapi.solarmanpv.com` | Solarman address |
| `SOLARMAN_STATION_ID` | no | first plant | For accounts with more than one plant |
| `SOLARMAN_DAILY_CALL_LIMIT` | no | `540` | Where the API stops calling Solarman each day. Logins do not count |
| `INVERTER_NAME` | no | `null` | Name to show, because Solarman does not report the model |
| `CORS_ALLOWED_ORIGINS` | no | `http://localhost:8081` | Addresses of the web app, separated by commas |
| `CLIENT_IP_HEADER` | no | | Header with the address of the visitor. Only behind a proxy that [always fills it](../api/authentication.md#protections) |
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

To use the API from other devices of the house, see [Setup](setup.md#home-network).

In production, the variables are in `/opt/zenite/.env`, on the server. Start from
[`deploy/.env.example`](../../deploy/.env.example). `deploy/compose.yaml` sets the addresses and `CLIENT_IP_HEADER`, and
uses one more:

| Variable | Required | Meaning |
|---|---|---|
| `EDGE_SECRET` | yes | What [Cloudflare sends](../deployment/cloudflare.md#the-secret-header) and Traefik demands. Letters and digits only |

## Apps

Each app has its own `.env.development.local`, which Git ignores. Start from its `.env.example`. In production, the
address of the mobile app is in `apps/mobile/.env.production`, which Git also ignores, and the one of the web app
comes from the [command of the build](../apps/builds.md#web).

| Variable | Required | Default | Meaning |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | yes | | Address of the API, without `/v1` |
| `APP_VARIANT` | no | | `development` builds "Zênite Dev". The scripts of `apps/mobile` set it |

Expo writes the variables inside the app when it starts or builds: restart it after changing them. Without a
valid address, or without HTTPS in production, the app says so when it opens.

The [notices](../apps/notices-setup.md) need no variable, but two more things in `apps/mobile`:

| What | Where | Meaning |
|---|---|---|
| `google-services.json` | File that Git ignores | The two Android apps in Firebase. The builds of Android stop without it. Lint, types and tests do not need it |
| `EXPO_PROJECT_ID` | Constant in `app.config.ts` | Project in Expo. It is public. Without it, the phone does not register |

Every `EXPO_PUBLIC_` variable is public. The App ID, the App Secret and the database address must never go to
the apps.
