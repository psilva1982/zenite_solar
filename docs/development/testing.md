# Testing

```sh
pnpm lint && pnpm test && pnpm build
```

The tests need Docker, because some use a real PostgreSQL. None of them calls the real Solarman.

| Package in `apps/api` | How it is tested |
|---|---|
| `internal/domain`, `internal/usecase` | Unit tests with a fake clock, gateway and stores |
| `internal/adapter/solarman` | Fake HTTP server with the responses of the Solarman documentation |
| `internal/adapter/postgres` | Real PostgreSQL in a container |
| `internal/adapter/httpapi` | Fake use cases. Every response is checked against `openapi.yaml` |
| `cmd/api` | The whole API with a real PostgreSQL and a fake Solarman, including an outage |

`TestDailyBudget` keeps an app open for 24 simulated hours and counts the calls. If it fails, the
[quota](../architecture/quota-and-cache.md) is at risk: do not raise its limits without checking them.

## Lint

- API: `gofmt`, `go vet`, `golangci-lint` and a check that the generated code is up to date.
- Contract: Redocly.

`go test` runs with the race detector. To run one test, in `apps/api`:

```sh
go test -race -run TestDailyBudget ./internal/usecase
```
