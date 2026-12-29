# Testing

```sh
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

The tests of the API need Docker, because some use a real PostgreSQL. None of them calls the real Solarman.

## API

| Package in `apps/api` | How it is tested |
|---|---|
| `internal/domain`, `internal/usecase` | Unit tests with a fake clock, gateway and stores |
| `internal/adapter/solarman` | Fake HTTP server with the responses of the Solarman documentation |
| `internal/adapter/postgres` | Real PostgreSQL in a container |
| `internal/adapter/httpapi` | Fake use cases. Every response is checked against `openapi.yaml` |
| `cmd/api` | The whole API with a real PostgreSQL and a fake Solarman, including an outage |

`TestDailyBudget` keeps an app open for 24 simulated hours and counts the calls. If it fails, the
[quota](../architecture/quota-and-cache.md) is at risk: do not raise its limits without checking them.

## Apps

| Workspace | How it is tested |
|---|---|
| `packages/api-client` | The axios instance. The lint checks the generated code |
| `packages/core` | Services with fixtures. Repositories and hooks with the real axios over a fake network |
| `packages/ui` | Blocks as on Android. What differs in the browser is in `*.web.test.tsx` |
| `apps/mobile`, `apps/web` | The real routes over the fake network, with every situation of the spec |

`@zenite/core/testing` has the fake network (`installFakeApi`) and the fixtures. An operation without a reply
answers with its fixture. Use it instead of mocking axios or a repository.

`packages/core` runs in UTC and again in the time zone of Tokyo, because the dates are of the plant, not of the
device. Classes are not compiled in the tests: check sizes and colors in the browser and on the emulator.

## Lint

- API: `gofmt`, `go vet`, `golangci-lint` and a check that the generated code is up to date.
- Contract: Redocly.
- Apps and packages: ESLint 9, with the names of the files, the order of the imports, one component per file and
  what each package may import. The generated client must be up to date.

`go test` runs with the race detector. To run one test, in `apps/api`:

```sh
go test -race -run TestDailyBudget ./internal/usecase
```
