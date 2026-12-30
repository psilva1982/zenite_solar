# Overview

```
web app ────┐
            ├── HTTPS ──> API (Go) ── HTTPS ──> Solarman
mobile app ─┘               │
     ^                      ├──> PostgreSQL
     └── Firebase <── Expo <┘
```

The apps never call Solarman. It does not accept calls from browsers, and the App Secret would leak
in the app bundle. The API holds the credentials, keeps the history, controls the call quota and sends the
[notices](../api/notices.md) of the Android app.

## Monorepo

| Path | Responsibility |
|---|---|
| `apps/api` | Go API with chi. The only one with access to Solarman and to the database |
| `apps/web` | Panel for the browser, with Expo and React Native Web |
| `apps/mobile` | App for Android and iOS, with Expo |
| `packages/api-contract` | `openapi.yaml`, the single source of the HTTP contract |
| `packages/api-client` | Client generated from the contract, for the apps |
| `packages/core` | Rules, texts, data and session of the apps, without anything visual |
| `packages/ui` | Theme, components and charts of the apps |
| `packages/config` | Common configuration of ESLint, TypeScript and Jest |
| `compose.yaml` | Runs the database, the migrations and the API on the computer of who develops |
| `deploy` | Services of production, and the script that changes the version on the server |
| `.github/workflows` | Checks, and the deploy after a merge into `main` |
| `docs` | This documentation |

Turborepo sees the API through the scripts in `apps/api/package.json`, which call the Go commands. Go
dependencies stay in `go.mod`.

The [web and mobile apps](../apps/README.md) share the blocks of the interface, the services and the
repositories. Each one assembles its own screens, because the design has different ones for each.

## Path of a request

1. The router checks the origin and the session, and validates the request against the contract.
2. The handler calls one use case.
3. The use case reads the database. If the data expired, it fetches from Solarman and stores the result.
4. The handler converts the domain types to the types of the contract.

On the side of the app, a repository checks the answer against the same contract, and a service turns it into
the texts that the screen shows.

In production, Cloudflare and Traefik come before the router. See [Deployment](../deployment/README.md).

Data is only fetched when an app asks for it, or for a notice. The only background job looks every minute for
[notices to send](decisions/0010-pending-notices-in-postgresql.md), and calls Solarman only when one is due and some
phone will get it.
