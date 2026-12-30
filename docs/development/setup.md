# Setup

Requirements: Node.js 24 or newer, pnpm, Go 1.27 or newer and Docker with Compose. For the Android app, also
the [Android tools](../apps/builds.md#android).

```sh
pnpm install
cp apps/api/.env.example apps/api/.env   # fill in the required variables
```

## Run with Docker

```sh
docker compose up --build -d --wait   # from the root of the repository
```

This starts the database, the migrations and the API, on <http://localhost:8080>. `/healthz` answers 200.

```sh
docker compose logs -f api   # logs, one JSON object per line
docker compose down          # stop, keeping the data
```

Changing `POSTGRES_PASSWORD` has no effect on a database that already exists.

## Run without Docker

Set `DATABASE_URL`, export the variables and run in `apps/api`:

```sh
set -a; . ./.env; set +a
go run ./cmd/api migrate
go run ./cmd/api serve
```

## Home network

By default, the port of the API is open only to the computer that runs Docker. The apps need it open to the
house. With `192.168.0.10` as the address of the computer, set in `apps/api/.env`:

```sh
API_BIND_ADDRESS=0.0.0.0
COOKIE_SECURE=false
CORS_ALLOWED_ORIGINS=http://192.168.0.10:8081
```

Start the API again with `docker compose up -d --wait`. A firewall must let the local network reach the ports
8080, 8081 and 8082.

**Accepted risk:** without HTTPS, the Solarman password crosses the home network in the open during the login, and
whoever is on that network can reach the API. Do not do this on a network that is not yours, nor forward these
ports to the internet. In production there is only HTTPS.

## Run the apps

Create `.env.development.local` in `apps/web` and in `apps/mobile`, both with the address of the computer:

```sh
EXPO_PUBLIC_API_URL=http://192.168.0.10:8080
```

| App | Command | Then |
|---|---|---|
| Web | `pnpm dev` in `apps/web` | Open `http://192.168.0.10:8081` |
| Android | `pnpm android:dev` in `apps/mobile`, with [`google-services.json`](../apps/notices-setup.md#2-the-project-in-firebase) there | "Zênite Dev" opens on the connected phone |

Open the web app by the address of the computer, not by `localhost`: the browser only sends the cookie of the
session when the page and the API have the same host. After the first time, `pnpm dev` is enough for the phone.

## Commands

| Command | Purpose |
|---|---|
| `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` | Run in every workspace, with the Turborepo cache |
| `pnpm generate` | Generate the code from the contract and from the SQL files |
| `pnpm turbo test --filter=@zenite/api` | Run in a single workspace |

`pnpm build` writes to `apps/api/dist/api` and to `apps/web/dist`. `docker compose build` builds the `zenite-api`
image, which has only the binary, the certificates and the time zones, and runs without root.
