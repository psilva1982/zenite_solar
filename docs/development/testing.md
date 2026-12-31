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
| `internal/adapter/expo` | Fake HTTP server. No test calls the real Expo |
| `internal/adapter/postgres` | Real PostgreSQL in a container |
| `internal/adapter/httpapi` | Fake use cases. Every response is checked against `openapi.yaml` |
| `cmd/api` | The whole API with a real PostgreSQL, a fake Solarman and a fake Expo, including an outage |

`TestDailyBudget` keeps an app open for 24 simulated hours and counts the calls, and `TestNoticesFitTheBudget` adds a
phone with notices. If one fails, the [quota](../architecture/quota-and-cache.md) is at risk: do not raise the limits
without checking them.

## Apps

| Workspace | How it is tested |
|---|---|
| `packages/api-client` | The axios instance. The lint checks the generated code |
| `packages/core` | Services with fixtures. Repositories and hooks with the real axios over a fake network |
| `packages/ui` | Blocks as on Android. What differs in the browser is in `*.web.test.tsx` |
| `apps/mobile`, `apps/web` | The real routes over the fake network, with every situation of the spec |

`@zenite/core/testing` has the fake network (`installFakeApi`) and the fixtures. An operation without a reply
answers with its fixture. Use it instead of mocking axios or a repository.

For the notices, `apps/mobile/__mocks__/expo-notifications.ts` answers as Android does. A test changes the
permission, the network and the taps in `src/testing/fake-phone.ts`. See the question, the icon and the delivery on a phone.

`packages/core` runs in UTC and again in the time zone of Tokyo, because the dates are of the plant, not of the
device. Classes are not compiled in the tests: check sizes and colors in the browser and on the emulator.

GitHub Actions starts without the cache of Jest, so the first import of the routes compiles the whole app. `openApp`
and `openPanel` import them outside the tests, where no time limit applies. To see the same on your machine, run
`pnpm jest --no-cache` in the app.

### Motion

The configuration of Jest runs the real Reanimated with the fake clock. Its resolver is joined to the one of React
Native in `packages/config/jest-resolver.js`. The test tools of Expo Router would put in its place one that does not move, so
`apps/mobile/jest.config.js` gives them the real one.

- `settle(ms)` lets the time go by, and `styleOf(element)` reads the style at that moment. Both are in
  `@zenite/ui/testing`. In the web app, read the `style` of the element.
- `styleOf` does not see classes: what a test must see goes in `style`.
- For "reduce motion", mock `use-is-still`.
- The state dot and the waiting cards use CSS animations, which Reanimated turns off in Jest. Look at them running.

## Deploy

| File | What it proves |
|---|---|
| `deploy/deploy.test.sh` | Every path of `deploy.sh`, with a fake `docker`. `pnpm test` runs it |
| `apps/web/scripts/check-image.sh` | What the web image serves: files, headers, cache and version. GitHub Actions runs it before sending the image |

## Lint

- API: `gofmt`, `go vet`, `golangci-lint` and a check that the generated code is up to date.
- Contract: Redocly.
- Workflows and scripts: by hand, with `actionlint` and `shellcheck`.
- Apps and packages: ESLint 9, with the names of the files, the order of the imports, one component per file and
  what each package may import. The generated client must be up to date.

`go test` runs with the race detector. To run one test, in `apps/api`:

```sh
go test -race -run TestDailyBudget ./internal/usecase
```
