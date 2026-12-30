# API layers

Dependencies point inward: `adapter` → `usecase` → `domain`. The `depguard` linter enforces it.

| Package in `apps/api` | Responsibility |
|---|---|
| `cmd/api` | Commands `serve`, `migrate` and `probe`. `serve.go` connects all the parts, and `notices.go` repeats the routine of the notices |
| `internal/config` | Reads and validates the environment variables |
| `internal/domain` | Entities, calculations and errors. Imports nothing from the project |
| `internal/usecase` | One type per operation. Defines the interfaces it needs in `ports.go` |
| `internal/adapter/httpapi` | Handlers, middlewares and conversion to the contract |
| `internal/adapter/solarman` | Gateway: converts Solarman responses to domain types |
| `internal/adapter/expo` | Client of the push service of Expo, with plain HTTP |
| `internal/adapter/postgres` | Repositories, queries and migrations |
| `internal/testdb` | PostgreSQL container for the integration tests |

## Use cases

- `Login`, `Sessions` and `Settings` serve their own routes.
- `GetOverview`, `GetGeneration`, `GetInverter` and `GetAlerts` serve one screen each.
- `PlantReader`, `CurveReader`, `EnergyReader` and `InverterReader` load data that several screens share.
- `Notifier` decides which [notice](../api/notices.md) to send and to which phones. `NoticeWriter` reads its numbers and
  writes its text.
- `Refresher` decides whether to use the stored data or fetch it. See [quota and cache](quota-and-cache.md).
  The routes and the notices share it, but each kind of data has its own wait after a failure, and the notices ask for
  the energy in their own way. Only a failure to read the state of the plant makes both wait.

## Calculations

- Savings are the energy times the current tariff.
- "Compared with yesterday at this time" integrates both power curves up to the last sample of today.
- An open month is the sum of its days, and an open year the sum of its months. Neither has a query of its
  own.
- The total since the installation is the counter of the inverter, which includes what never reached the
  history. So it may be above the sum of the years. The sum replaces it when there is no counter, or when the
  counter is lower because the inverter was replaced.
- The worst day ignores today, which is not over.
- `domain.DeriveStatus` tells whether the plant is generating, resting or without data. It uses the
  sunrise and the sunset at the plant, with a margin of 60 minutes.

## Generated code

Run `pnpm generate` after changing the sources. The lint fails if the generated code is outdated.

| Source | Generated |
|---|---|
| `packages/api-contract/openapi.yaml` | `internal/adapter/httpapi/gen` |
| `internal/adapter/postgres/{migrations,queries}` | `internal/adapter/postgres/gen` |

The versions of the generators are in `apps/api/tools/go.mod`.
