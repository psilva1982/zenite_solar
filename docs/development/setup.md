# Setup

Requirements: Node.js 24 or newer, pnpm, Go 1.27 or newer and Docker with Compose.

```sh
pnpm install
cp apps/api/.env.example apps/api/.env   # fill in the required variables
```

Before the first login, [record the real responses](../architecture/solarman.md#recording-real-responses) of
your plant. They confirm the units and fields that the API assumes.

## Run with Docker

From the root of the repository:

```sh
docker compose up --build -d --wait
```

This starts the database, applies the migrations and starts the API on <http://localhost:8080>.
`/healthz` answers 200 when it is ready.

```sh
docker compose logs -f api   # logs, one JSON object per line
docker compose down          # stop, keeping the data
```

The password of the database is set when its volume is created. Changing `POSTGRES_PASSWORD` later has no
effect on an existing volume.

## Run without Docker

The API does not read `.env` by itself. Set `DATABASE_URL`, export the variables and run in `apps/api`:

```sh
set -a; . ./.env; set +a
go run ./cmd/api migrate
go run ./cmd/api serve
```

## Access from other devices

By default, the port is open only to the computer that runs Docker, because the login must not cross the
network without HTTPS. To use the API from a phone or another computer, put a proxy with HTTPS in front of
it and add the address of the web app to `CORS_ALLOWED_ORIGINS`.

## Commands

| Command | Purpose |
|---|---|
| `pnpm lint`, `pnpm test`, `pnpm build` | Run in every workspace, with the Turborepo cache |
| `pnpm generate` | Generate the code from the contract and from the SQL files |
| `pnpm turbo test --filter=@zenite/api` | Run in a single workspace |

`pnpm build` writes the binary to `apps/api/dist/api`. `docker compose build` builds the `zenite-api` image,
which has only the binary, the certificates and the time zones, and runs without root.
