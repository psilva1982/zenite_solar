# Overview

```
web app ────┐
            ├── HTTPS ──> API (Go) ── HTTPS ──> Solarman
mobile app ─┘               │
                            └──> PostgreSQL
```

The apps never call Solarman. It does not accept calls from browsers, and the App Secret would leak
in the app bundle. The API holds the credentials, keeps the history and controls the call quota.

## Monorepo

| Path | Responsibility |
|---|---|
| `apps/api` | Go API with chi. The only one with access to Solarman and to the database |
| `packages/api-contract` | `openapi.yaml`, the single source of the HTTP contract |
| `compose.yaml` | Runs the database, the migrations and the API |
| `docs` | This documentation |

Turborepo sees the API through the scripts in `apps/api/package.json`, which call the Go commands. Go
dependencies stay in `go.mod`.

The web and mobile apps are the [next stage](../out-of-scope.md). They will share the interface, the
services and the repositories through packages, with a client generated from the same contract.

## Path of a request

1. The router checks the origin and the session, and validates the request against the contract.
2. The handler calls one use case.
3. The use case reads the database. If the data expired, it fetches from Solarman and stores the result.
4. The handler converts the domain types to the types of the contract.

Data is only fetched when an app asks for it. There is no background job, so nothing is spent while
nobody is looking.
