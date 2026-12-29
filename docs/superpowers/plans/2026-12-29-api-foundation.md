# API Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Entregar o monorepo Turborepo e a API Go que entra na Solarman, guarda as credenciais e serve os dados das telas do Zênite.

**Architecture:** Contrato primeiro: `packages/api-contract/openapi.yaml` gera o servidor chi. A API tem três camadas (`adapter` → `usecase` → `domain`). Os dados são buscados na Solarman sob demanda, com validade por tipo, limite diário e última leitura salva no PostgreSQL.

**Tech Stack:** Turborepo, pnpm, Go, chi, oapi-codegen (strict server), PostgreSQL, pgx, sqlc, sql-migrate, testcontainers-go, Docker Compose.

**Spec:** `docs/superpowers/specs/2026-12-29-api-foundation-design.md`

## Global Constraints

- Regras do repositório em `CLAUDE.md`. Usar Serena para navegar no código e Context7 antes de usar uma biblioteca.
- Mensagens de commit sem `Co-Authored-By`.
- Código, nomes e comentários em inglês. Arquivos Go em `snake_case`; os demais em `kebab-case`.
- Módulo Go: `github.com/psilva1982/zenite_solar/apps/api`, com `go 1.27`.
- Versões: turbo 2.11.17, pnpm 11.21.0 (`packageManager`), chi v5.5.0, cors v1.2.2, httprate v0.16.1, oapi-codegen v2.9.0, nethttp-middleware v1.3.1, pgx v5.14.1, sql-migrate v1.8.1, sqlc v1.32.0, testcontainers-go v0.45.0, go-sunrise v1.1.0, x/sync v0.25.0, golangci-lint v2.16.0, testify v1.12.1.
- App ID, App Secret, senha e token da Solarman nunca aparecem em log, erro, resposta ou Git.
- Potência em kW, energia em kWh, instantes em RFC 3339 no fuso da usina. Dado ausente é `null`, nunca zero.
- Testes nunca chamam a Solarman real e usam relógio falso (`func() time.Time`), sem `time.Sleep`. Só o pacote `postgres` usa contêiner.
- `domain` não importa `usecase` nem `adapter`; `usecase` não importa `adapter`. Tipos do sqlc e do oapi-codegen não saem do próprio adapter.

## Review Focus

1. A Solarman devolve lista vazia ou `null` (madrugada, usina nova): campos `null`, sem erro e sem buscar de novo a cada requisição. → Task 6
2. O usuário fecha o app no meio de uma busca: quem espera o mesmo dado ainda recebe a resposta. → Task 6
3. O fuso da usina vem vazio, inválido, ou a imagem Docker não tem a base de fusos: a API usa `America/Sao_Paulo` e não cai. → Tasks 3 e 9
4. O usuário troca a senha na Solarman com dois aparelhos conectados: os dois recebem `session_expired`, não 502. → Task 7
5. Período futuro ou anterior à instalação: 400 no primeiro caso, itens `null` no segundo, sem gastar cota. → Task 8

## Estrutura de arquivos

```
package.json  pnpm-workspace.yaml  turbo.json  compose.yaml  .env.example  .gitignore
packages/api-contract/  package.json  openapi.yaml  redocly.yaml
apps/api/
  package.json  go.mod  tools/go.mod  sqlc.yaml  oapi-codegen.yaml  .golangci.yml  Dockerfile
  scripts/check-generated.sh
  cmd/api/                main.go serve.go migrate.go probe.go
  internal/config/        config.go
  internal/domain/        date.go plant.go status.go curve.go energy.go inverter.go alert.go
                          settings.go session.go reading.go errors.go
  internal/usecase/       ports.go connection.go refresher.go plant_reader.go curve_reader.go
                          energy_reader.go login.go sessions.go settings.go overview.go
                          generation.go inverter.go alerts.go
  internal/adapter/solarman/   client.go sanitize.go probe.go gateway.go metrics.go testdata/
  internal/adapter/postgres/   migrate.go migrations/ queries/ gen/ *_store.go
  internal/adapter/httpapi/    gen/ router.go session_middleware.go origin_middleware.go
                               problem.go handlers.go mapping.go
```

---

### Task 1: Monorepo e contrato

**Files:**
- Create: arquivos da raiz, `packages/api-contract/*`, `apps/api/{package.json,go.mod,tools/go.mod,oapi-codegen.yaml,.golangci.yml,scripts/check-generated.sh}`, `apps/api/internal/adapter/httpapi/gen/api.gen.go` (gerado)
- Modify: `.gitignore` (já existe; acrescentar, não substituir)

**Interfaces:**
- Produces: `gen.StrictServerInterface` com as operações `createSession`, `getCurrentSession`, `deleteCurrentSession`, `getOverview`, `getGeneration`, `getInverter`, `getAlerts`, `getSettings`, `updateSettings`; `gen.GetSpec()`.

- [ ] **Step 1: Criar a raiz.** `package.json` privado com `packageManager: "pnpm@11.21.0"` e os scripts `lint`, `test`, `build`, `generate` chamando `turbo run <tarefa>`. `pnpm-workspace.yaml` com `apps/*` e `packages/*`. `.gitignore`: `node_modules`, `.turbo`, `.env`, `dist`, `.playwright-mcp`, `.serena`.

- [ ] **Step 2: Criar `turbo.json`.** Tarefas `generate` (sem cache), `lint`, `test` e `build` (`outputs: ["dist/**"]`). `lint`, `test` e `build` incluem `$TURBO_DEFAULT$` e `$TURBO_ROOT$/packages/api-contract/openapi.yaml` em `inputs`.

- [ ] **Step 3: Escrever `openapi.yaml`.** OpenAPI 3.0.3, `servers: [{url: /v1}]`. `?` indica `nullable: true`; todos os campos são `required`. Toda operação tem resposta `default` com `application/problem+json` e o schema `Problem`. Esquemas de segurança: `bearerAuth` (http bearer) e `cookieAuth` (cookie `zenite_session`), exigidos em tudo, menos em `createSession`.

| Schema | Campos |
|---|---|
| `Problem` | `type`, `title`, `status` int, `code`, `detail?` |
| `CreateSessionRequest` | `email` (format email), `password` (minLength 1), `client` (`web`, `mobile`) |
| `CreatedSession` | `expiresAt`, `token?` |
| `Session` | `email`, `expiresAt` |
| `Freshness` | `measuredAt?`, `fetchedAt`, `stale` bool, `staleReason?` (`solarman_unavailable`, `quota_exhausted`) |
| `PowerSample` | `at`, `powerKw` |
| `EnergyPoint` | `start` (date), `energyKwh?` |
| `PowerCurve` | `samples: PowerSample[]`, `peak?: PowerSample`, `freshness` |
| `DeviceState` | `online`, `alarm`, `offline`, `unknown` |
| `Overview` | `status` (`generating`, `resting`, `no_data`); `plant{name, capacityKwp?, inverterName?}`; `power{powerKw?, collectorState, freshness}`; `curve: PowerCurve`; `today{energyKwh?, changeRatio?, freshness}`; `month{energyKwh?, changeRatio?, savings?, tariffPerKwh, freshness}`; `totalEnergyKwh?` |
| `Generation` | `period`, `date`, `energy?{items: EnergyPoint[], freshness}`, `curve?: PowerCurve`, `totalKwh?`, `averageKwh?`, `best?: EnergyPoint`, `worst?: EnergyPoint`, `previousTotalKwh?`, `savings?` |
| `Inverter` | `status`, `serialNumber?`, `inverterState`, `collectorState`, `strings[]{name, voltage?, current?, powerKw?}`, `ac{voltage?, current?, powerKw?, frequencyHz?}`, `temperatureC?`, `freshness` |
| `Alerts` | `month`, `available` bool, `items[]{name, level?, startedAt, endedAt?}`, `freshness`. `level`: `notice`, `warning`, `fault` |
| `Settings` | `tariffPerKwh`, `refreshIntervalMinutes` (enum 5, 10, 15), `estimatedDailyCalls` |
| `UpdateSettings` | `tariffPerKwh` (0 a 9999.9999), `refreshIntervalMinutes` (enum 5, 10, 15) |

Parâmetros: `getGeneration` recebe `period` (`day`, `month`, `year`, `total`, obrigatório) e `date` (string, opcional); `getAlerts` recebe `month` (`^\d{4}-\d{2}$`, opcional). `createSession` responde 201 e `deleteCurrentSession` 204, ambos com o cabeçalho opcional `Set-Cookie`.

- [ ] **Step 4: Validar o contrato.** Script `lint` do pacote: `redocly lint openapi.yaml` (`@redocly/cli` 2.99.0).
Run: `pnpm install && pnpm --filter @zenite/api-contract lint`
Expected: `Your API description is valid`

- [ ] **Step 5: Fixar as ferramentas Go.** Em `apps/api`: `go get -modfile=tools/go.mod -tool <pacote>@<versão>` para `github.com/oapi-codegen/oapi-codegen/v2/cmd/oapi-codegen` e `github.com/sqlc-dev/sqlc/cmd/sqlc`. O chamado é `go tool -modfile=tools/go.mod <ferramenta>`. O golangci-lint roda por `go run github.com/golangci/golangci-lint/v2/cmd/golangci-lint@v2.16.0`, para não misturar dependências. A primeira execução compila as ferramentas e demora; depois usa o cache do Go.

- [ ] **Step 6: Gerar o servidor.** `oapi-codegen.yaml` com `package: gen`, `chi-server`, `strict-server`, `models` e `embedded-spec`, saída em `internal/adapter/httpapi/gen/api.gen.go`. Scripts de `apps/api/package.json`: `generate`, `lint` (`gofmt -l`, `go vet`, golangci-lint e `scripts/check-generated.sh`), `test` (`go test -race ./...`), `build` (`go build -o dist/api ./cmd/api`). O `check-generated.sh` gera em pasta temporária, compara com `diff` e, a partir da Task 4, roda também `sqlc diff`.

- [ ] **Step 7: Verificar.** Criar `cmd/api/main.go` que aceita `serve`, `migrate` e `probe` e, por enquanto, sai com código 2 e a lista de subcomandos.
Run: `pnpm turbo lint test build`
Expected: todas as tarefas com sucesso. Alterar `openapi.yaml` sem gerar de novo faz o `lint` de `apps/api` falhar.

- [ ] **Step 8: Commit** `feat: add monorepo skeleton and API contract`

---

### Task 2: Cliente da Solarman e `probe`

**Files:**
- Create: `internal/config/config.go`, `internal/domain/errors.go`, `internal/adapter/solarman/{client,sanitize,probe}.go`, `cmd/api/probe.go`
- Test: `config_test.go`, `client_test.go`, `sanitize_test.go`, `probe_test.go` nas mesmas pastas

**Interfaces:**
- Produces:

```go
// config
type Config struct {
	DatabaseURL, SolarmanBaseURL, SolarmanAppID, SolarmanAppSecret string
	SolarmanStationID   *int64
	DailyCallLimit      int
	AllowedEmail        string
	InverterName        *string
	CORSAllowedOrigins  []string
	CookieSecure        bool
	HTTPAddr            string
	LogLevel            slog.Level
}
func Load(getenv func(string) string) (Config, error) // the error lists every missing or invalid variable
func LoadProbe(getenv func(string) string) (Config, error) // same, but DATABASE_URL is optional

// domain
var ErrInvalidCredentials, ErrSessionExpired, ErrQuotaExhausted, ErrSolarmanUnavailable,
	ErrCapabilityLocked, ErrInvalidPeriod, ErrNoPlant error

// solarman
type BeforeRequest func(ctx context.Context, login bool) error
func NewClient(baseURL, appID, appSecret string, httpClient *http.Client, before BeforeRequest) *Client
func (c *Client) token(ctx context.Context, email, password string) (json.RawMessage, error)
func (c *Client) post(ctx context.Context, accessToken, path string, body any) (json.RawMessage, error)
func Sanitize(raw json.RawMessage, serials []string) (json.RawMessage, error)
func Probe(ctx context.Context, c *Client, email, password, outDir string, now time.Time) error
```

- [ ] **Step 1: Testes de `config`.** Variáveis e padrões da tabela "Configuração" da spec. `TestLoadListsAllMissing`: sem nada, o erro contém `DATABASE_URL`, `SOLARMAN_APP_ID`, `SOLARMAN_APP_SECRET` e `ALLOWED_EMAIL`. `TestLoadProbeWithoutDatabase`: sem `DATABASE_URL`, não há erro. `TestLoadDefaults`: `DailyCallLimit == 540`, `CookieSecure == true`, `HTTPAddr == ":8080"`, `CORSAllowedOrigins == ["http://localhost:8081"]`.

- [ ] **Step 2: Testes do cliente**, com `httptest.Server`:

| Teste | Entrada | Esperado |
|---|---|---|
| `TestTokenSendsHashedPassword` | senha `secret` | `POST /account/v1.0/token?appId=<id>&language=en`; corpo com `appSecret`, `email` e `password == "2bb80d537b1da3e38bd30361aa855686bde0eacd7162fef6a25fe97bf527a25b"` |
| `TestPostSendsBearer` | token `abc` | `Authorization: bearer abc`, `language=en` |
| `TestErrorInHTTP200` | 200 com `success:false, code:"2101010"` | `errors.Is(err, domain.ErrQuotaExhausted)` |
| `TestRetriesOnceOn5xx` | 503 e depois 200 | sucesso, 2 requisições, `before` chamado 2 vezes |
| `TestDoesNotRetryBusinessError` | `success:false` | 1 requisição |
| `TestBeforeRequestBlocks` | `before` devolve `ErrQuotaExhausted` | nenhuma requisição enviada |
| `TestErrorsHideSecrets` | servidor fechado | `err.Error()` sem App Secret, senha nem token |

Códigos: `2101010` → `ErrQuotaExhausted`; `2101009` → `ErrCapabilityLocked`; `2101017`, `2101019`, `2101025`, `2101028` → `ErrInvalidCredentials` em `token` e `ErrSessionExpired` em `post`; o resto → `ErrSolarmanUnavailable`, com o código no texto. Tempo limite de 10 s por requisição.

- [ ] **Step 3: Testes de `Sanitize`.** Funciona por lista de permissão: strings só passam nas chaves `key`, `name` e `unit` dentro de `dataList`, `value` dentro de `dataList`, e em `deviceType`, `networkStatus`, `regionTimezone`, `type`, `code`, `msg`, `alertName`, `showName`, `dateTime`, `lastUpdateTime`, `token_type`, `expires_in`. As demais viram `"REDACTED"`. Números em chaves que contenham `lat`, `lng`, `phone`, `uid`, `userId`, `region` ou terminem em `id`/`Id` viram `1`. Qualquer valor que contenha um serial de `serials`, e `value` cuja `key` comece com `SN`, vira `"REDACTED"`. O teste usa um JSON com um caso de cada e compara o resultado inteiro.

- [ ] **Step 4: Rodar e ver falhar.** Run: `go test ./internal/config ./internal/adapter/solarman` · Expected: FAIL (não compila)

- [ ] **Step 5: Implementar** `config`, `client` e `Sanitize` até passar.

- [ ] **Step 6: Implementar `Probe`.** `TestProbeWritesSanitizedFiles`, com servidor falso, espera em `outDir`: `token.json`, `station_list.json`, `station_device.json`, `history_frame.json` (ontem), `history_day.json` (mês até hoje, no máximo 30 dias), `history_month.json`, `history_year.json`, `device_current_data.json` (inversor), `alert_v2.json`, `alert_v1.json`, `balance.json`. Um endpoint recusado grava `{"code": ..., "success": false}` e não interrompe os demais. Nenhum arquivo contém o e-mail, o token ou o serial do teste.

- [ ] **Step 7: Ligar `api probe -out <dir>`.** Usa `config.LoadProbe` e `ALLOWED_EMAIL`, e pede a senha no terminal, sem eco (`golang.org/x/term`).

- [ ] **Step 8: Verificar e commit.** Run: `pnpm turbo lint test --filter=@zenite/api` · Expected: PASS · Commit `feat(api): add Solarman client and probe command`

- [ ] **Step 9: Ponto de parada para o usuário.** Pedir que ele rode, em `apps/api`, com as variáveis exportadas: `go run ./cmd/api probe -out internal/adapter/solarman/testdata/recorded`. Ele confere os arquivos antes do commit. As Tasks 3 a 9 não dependem disso; a Task 10, sim.

---

### Task 3: Domínio

**Files:** Create: `internal/domain/{date,plant,status,curve,energy,inverter,alert,settings,session,reading}.go` e os testes correspondentes

**Interfaces:**
- Produces:

```go
type Date struct { Year int; Month time.Month; Day int }
func DateOf(t time.Time, loc *time.Location) Date
func (d Date) Start(loc *time.Location) time.Time
func (d Date) AddDays(n int) Date
func (d Date) Before(o Date) bool
func (d Date) String() string // YYYY-MM-DD

type Period string // PeriodDay, PeriodMonth, PeriodYear, PeriodTotal
func ParsePeriodDate(p Period, raw string, today Date) (Date, error) // ErrInvalidPeriod for bad format or future; first day of the period

type StaleReason string // StaleSolarmanUnavailable, StaleQuotaExhausted
type Freshness struct { MeasuredAt *time.Time; FetchedAt time.Time; Stale bool; StaleReason StaleReason }
type Reading[T any] struct { Value T; Freshness Freshness }

type DeviceState string // DeviceOnline, DeviceAlarm, DeviceOffline, DeviceUnknown
type Plant struct { SolarmanID int64; Name string; CapacityKWp, Latitude, Longitude *float64; Timezone string; StartedAt *time.Time }
func (p Plant) Location() *time.Location
func (p Plant) SolarWindow(d Date) (start, end time.Time) // sunrise + 60 min, sunset - 60 min
type PlantState struct { Plant Plant; PowerKW *float64; Collector DeviceState; MeasuredAt *time.Time }
type Device struct { SolarmanID int64; SerialNumber string; Type DeviceType } // DeviceInverter, DeviceCollector, DeviceOther

type PlantStatus string // StatusGenerating, StatusResting, StatusNoData
func DeriveStatus(now time.Time, s PlantState) PlantStatus

type PowerSample struct { At time.Time; PowerKW float64 }
type DayCurve struct { Day Date; Samples []PowerSample; Closed bool }
func (c DayCurve) Peak() *PowerSample
func (c DayCurve) EnergyUntil(t time.Time) float64

type Granularity string // GranularityDay, GranularityMonth, GranularityYear
type EnergyPoint struct { Start Date; EnergyKWh *float64; Closed bool }
func SumEnergy(points []EnergyPoint) *float64 // nil when every value is nil
func ChangeRatio(current, previous *float64) *float64 // nil when previous is nil or zero

type InverterReading struct { State DeviceState; SerialNumber string; Strings []StringReading; AC ACReading; TemperatureC *float64 }
type StringReading struct { Name string; Voltage, Current, PowerKW *float64 }
type ACReading struct { Voltage, Current, PowerKW, FrequencyHz *float64 }
type AlertLevel string // AlertNotice, AlertWarning, AlertFault
type Alert struct { Name string; Level *AlertLevel; StartedAt time.Time; EndedAt *time.Time }
type AlertList struct { Available bool; Alerts []Alert }

type Settings struct { TariffPerKWh float64; RefreshInterval time.Duration }
func (s Settings) EstimatedDailyCalls() int
func (s Settings) Savings(energyKWh *float64) *float64 // two decimals
type SolarmanToken struct { AccessToken string; ExpiresAt time.Time }
type Session struct { Email string; ExpiresAt time.Time }
```

- [ ] **Step 1: Teste de `DeriveStatus`.** Usina sem coordenadas, então a janela é 07:00–17:00 (06:00–18:00 menos as margens). Hoje é 2026-06-15.

| Agora | Última medição | kW | Esperado |
|---|---|---|---|
| 10:00 | 09:55 | 3.0 | `generating` |
| 10:00 | 09:55 | 0 | `resting` |
| 14:30 | 14:00 | 3.0 | `generating` |
| 14:31 | 14:00 | 3.0 | `no_data` |
| 22:00 | 14:00 | 3.0 | `no_data` |
| 22:00 | 17:40 | 0.1 | `resting` |
| 06:30 | ontem 17:50 | 0.1 | `resting` |
| 06:30 | ontem 14:00 | 3.0 | `no_data` |
| 07:05 | ontem 17:50 | 0.1 | `no_data` |
| 10:00 | nenhuma | `nil` | `no_data` |

- [ ] **Step 2: Demais testes.**
  - `TestSolarWindowUsesCoordinates`: −23.55, −46.63, 2026-06-15: início entre 07:35 e 08:00, fim entre 16:15 e 16:40, horário de São Paulo.
  - `TestLocationFallback`: `""` e `"Nowhere/City"` → `America/Sao_Paulo`; `"PRC"` → aceito. O pacote importa `time/tzdata`.
  - `TestEnergyUntil`: amostras 10:00/2 kW e 11:00/4 kW: até 11:00 = 3.0; até 10:30 = 1.25 (interpola); até 09:00 = 0; uma única amostra = 0.
  - `TestPeak`: maior potência, a mais cedo em caso de empate; `nil` sem amostras.
  - `TestSumEnergy`: `[nil, 2, 3]` = 5; `[nil, nil]` = `nil`. `TestChangeRatio`: 3.0 e 2.5 = 0.2; anterior 0 = `nil`.
  - `TestEstimatedDailyCalls`: 5 min = 494, 10 = 326, 15 = 270. Fórmula: `2*(840/interval) + 56 + 56 + 28 + 10 + 8`.
  - `TestSavings`: 512 kWh × 0.95 = 486.40.
  - `TestParsePeriodDate`: hoje 2026-12-29. `month`/`2026-12` → 2026-12-01; `month`/`""` → 2026-12-01; `month`/`2026-12-01`, `month`/`2027-01` e `day`/`2026-02-30` → `ErrInvalidPeriod`; `total` com data → `ErrInvalidPeriod`.

- [ ] **Step 3: Ver falhar, implementar, ver passar.** Run: `go test -race ./internal/domain` · Expected: FAIL, depois PASS. Em `DeriveStatus`, medição com até 30 minutos é recente. Se não for recente: dentro da janela de hoje → `no_data`; fora dela, compara a última medição com o fim da janela mais recente que já terminou.

- [ ] **Step 4: Commit** `feat(api): add domain rules`

---

### Task 4: PostgreSQL

**Files:**
- Create: `sqlc.yaml`, `internal/adapter/postgres/{migrate.go,migrations/0001_init.sql,queries/*.sql,gen/,account_store.go,session_store.go,settings_store.go,plant_store.go,energy_store.go,curve_store.go,snapshot_store.go,call_counter.go}`, `internal/usecase/ports.go`, `cmd/api/migrate.go`
- Test: `internal/adapter/postgres/*_test.go`

**Interfaces:**
- Consumes: tipos da Task 3.
- Produces, em `usecase/ports.go` (implementadas por `postgres.New<Nome>(pool *pgxpool.Pool)`):

```go
type AccountStore interface {
	Get(ctx context.Context) (email string, token domain.SolarmanToken, found bool, err error)
	Save(ctx context.Context, email string, token domain.SolarmanToken) error
}
type SessionStore interface {
	Create(ctx context.Context, hash []byte, createdAt, expiresAt time.Time) error
	Find(ctx context.Context, hash []byte) (expiresAt time.Time, found bool, err error)
	Delete(ctx context.Context, hash []byte) error
	DeleteAll(ctx context.Context) error
	DeleteExpired(ctx context.Context, now time.Time) error
}
type SettingsStore interface {
	Get(ctx context.Context) (domain.Settings, error)
	Save(ctx context.Context, s domain.Settings) error
}
type PlantStore interface {
	Get(ctx context.Context) (plant domain.Plant, devices []domain.Device, found bool, err error)
	Save(ctx context.Context, plant domain.Plant, devices []domain.Device) error
}
type StoredEnergy struct { Point domain.EnergyPoint; FetchedAt time.Time }
type EnergyStore interface {
	List(ctx context.Context, g domain.Granularity, from, to domain.Date) ([]StoredEnergy, error) // inclusive, ordered
	Upsert(ctx context.Context, g domain.Granularity, points []domain.EnergyPoint, fetchedAt time.Time) error
}
type CurveStore interface {
	Get(ctx context.Context, day domain.Date) (*domain.Reading[domain.DayCurve], error) // nil when absent
	Save(ctx context.Context, r domain.Reading[domain.DayCurve]) error
}
type SnapshotStore interface {
	Get(ctx context.Context, kind, period string, into any) (*domain.Freshness, error) // nil when absent
	Save(ctx context.Context, kind, period string, value any, f domain.Freshness) error
}
```

E em `postgres`: `Migrate(ctx, databaseURL) (int, error)`, `NewCallCounter(pool)`, `(*CallCounter).Reserve(ctx, day domain.Date, limit int) error` (`ErrQuotaExhausted` no limite) e `Record(ctx, day domain.Date) error`.

- [ ] **Step 1: Escrever `0001_init.sql`:**

```sql
-- +migrate Up
CREATE TABLE solarman_account (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    email text NOT NULL,
    access_token text NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE TABLE sessions (
    token_hash bytea PRIMARY KEY,
    created_at timestamptz NOT NULL,
    expires_at timestamptz NOT NULL
);
CREATE TABLE settings (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    tariff_per_kwh numeric(8, 4) NOT NULL DEFAULT 0.95 CHECK (tariff_per_kwh >= 0),
    refresh_interval_minutes smallint NOT NULL DEFAULT 5 CHECK (refresh_interval_minutes IN (5, 10, 15))
);
INSERT INTO settings DEFAULT VALUES;
CREATE TABLE plant (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    solarman_id bigint NOT NULL,
    name text NOT NULL,
    capacity_kwp double precision,
    timezone text NOT NULL,
    latitude double precision,
    longitude double precision,
    started_at timestamptz
);
CREATE TABLE devices (
    solarman_id bigint PRIMARY KEY,
    serial_number text NOT NULL,
    type text NOT NULL CHECK (type IN ('inverter', 'collector', 'other'))
);
CREATE TABLE generation (
    granularity text NOT NULL CHECK (granularity IN ('day', 'month', 'year')),
    period_start date NOT NULL,
    energy_kwh double precision,
    closed boolean NOT NULL,
    fetched_at timestamptz NOT NULL,
    PRIMARY KEY (granularity, period_start)
);
CREATE TABLE power_curves (
    day date PRIMARY KEY,
    measured_at timestamptz,
    closed boolean NOT NULL,
    fetched_at timestamptz NOT NULL
);
CREATE TABLE power_samples (
    day date NOT NULL REFERENCES power_curves (day) ON DELETE CASCADE,
    measured_at timestamptz NOT NULL,
    power_kw double precision NOT NULL,
    PRIMARY KEY (day, measured_at)
);
CREATE TABLE snapshots (
    kind text NOT NULL,
    period text NOT NULL DEFAULT '',
    payload jsonb NOT NULL,
    measured_at timestamptz,
    fetched_at timestamptz NOT NULL,
    PRIMARY KEY (kind, period)
);
CREATE TABLE solarman_calls (
    day date PRIMARY KEY,
    calls integer NOT NULL
);

-- +migrate Down
DROP TABLE solarman_calls, snapshots, power_samples, power_curves, generation, devices, plant, settings, sessions, solarman_account;
```

- [ ] **Step 2: Configurar o sqlc.** `engine: postgresql`, `schema: internal/adapter/postgres/migrations`, `queries: internal/adapter/postgres/queries`, `sql_package: pgx/v5`, `emit_pointers_for_null_types: true`, saída em `internal/adapter/postgres/gen`. Ler a tarifa como `tariff_per_kwh::float8`. Acrescentar `sqlc diff` ao `check-generated.sh`.

- [ ] **Step 3: Testes**, com um contêiner `postgres:18-alpine` por pacote (`TestMain`) e `TRUNCATE` entre testes:
  - `TestMigrateIsIdempotent`: a segunda execução aplica 0 migrations.
  - Ida e volta de cada store, inclusive `nil` em `EnergyKWh`, coordenadas e `MeasuredAt`; instantes comparados com `time.Time.Equal`.
  - `TestSettingsDefaults`: 0.95 e 5 minutos em banco novo.
  - `TestPlantSaveReplacesDevices`: salvar de novo remove os equipamentos antigos.
  - `TestCurveSaveReplacesSamples`: menos amostras na segunda gravação não deixam sobras.
  - `TestReserveStopsAtLimit`: 20 goroutines com limite 10 → 10 sucessos, 10 `ErrQuotaExhausted`; `Record` passa do limite sem erro.

- [ ] **Step 4: Ver falhar, implementar, ver passar.** `Migrate` abre `sql.Open("pgx", url)`, usa `EmbedFileSystemMigrationSource` e `migrate.ExecContext(ctx, db, "postgres", source, migrate.Up)`. `Reserve` é uma única instrução: `INSERT ... ON CONFLICT (day) DO UPDATE SET calls = solarman_calls.calls + 1 WHERE solarman_calls.calls < @call_limit RETURNING calls`. Gravações em mais de uma tabela usam transação.
Run: `go test -race ./internal/adapter/postgres` · Expected: FAIL, depois PASS

- [ ] **Step 5: Ligar `api migrate`**, que imprime quantas migrations aplicou. Commit `feat(api): add PostgreSQL storage`

---

### Task 5: Gateway da Solarman

**Files:** Create: `internal/adapter/solarman/{gateway,metrics}.go`, `testdata/docs/*.json` · Modify: `internal/usecase/ports.go` · Test: `gateway_test.go`, `metrics_test.go`

**Interfaces:**
- Consumes: `Client.token`, `Client.post` (Task 2).
- Produces, em `usecase/ports.go` (implementada por `solarman.NewGateway(c *Client, now func() time.Time)`):

```go
type SolarmanGateway interface {
	Login(ctx context.Context, email, password string) (domain.SolarmanToken, error)
	ListPlants(ctx context.Context, token string) ([]domain.PlantState, error)
	ListDevices(ctx context.Context, token string, plantID int64) ([]domain.Device, error)
	PowerSamples(ctx context.Context, token string, plant domain.Plant, day domain.Date) ([]domain.PowerSample, error)
	Energy(ctx context.Context, token string, plant domain.Plant, g domain.Granularity, from, to domain.Date) ([]domain.EnergyPoint, error)
	Inverter(ctx context.Context, token, serialNumber string) (domain.InverterReading, *time.Time, error)
	Alerts(ctx context.Context, token string, plant domain.Plant, from, to domain.Date) ([]domain.Alert, error)
}
```

- [ ] **Step 1: Criar os exemplos.** `testdata/docs/` recebe os exemplos de resposta da documentação da Solarman para `station/v1.0/list`, `station/v1.0/device`, `station/v1.0/history` e `device/v1.0/currentData`. Para o token: `{"success":true,"access_token":"t","token_type":"bearer","expires_in":"5183999"}`.

- [ ] **Step 2: Testes:**
  - `TestListPlants`: `generationPower: 678.0` → 0.678 kW; `installedCapacity` sem conversão; `lastUpdateTime: 1580621692.000000000` → 2020-02-02T05:34:52Z; `networkStatus` `ALL_OFFLINE` → `DeviceOffline`, `NORMAL` → `DeviceOnline`, outro valor → `DeviceUnknown`.
  - `TestListDevicesTypes`: `COLLECTOR` e `C0LLECTOR` → `DeviceCollector`; `INVERTER` e `MICRO_INVERTER` → `DeviceInverter`.
  - `TestInverterState`: 1 → `DeviceOnline`, 2 → `DeviceAlarm`, 3 → `DeviceOffline`.
  - `TestEnergySplitsAt30Days`: 2026-12-01 a 2026-12-31 → duas requisições, `[12-01, 12-30]` e `[12-31, 12-31]`, com `timeType` 2; 30 dias → uma.
  - `TestEnergyFormats`: mês usa `timeType` 3 e `YYYY-MM`; ano usa 4 e `YYYY`; o dia vem de `year`, `month`, `day`.
  - `TestPowerSamples`: `timeType` 1, W → kW, em ordem de horário; item sem `generationPower` é ignorado.
  - `TestNullLists`: `stationDataItems: null` e `stationList: null` → lista vazia, sem erro.
  - `TestLoginExpiry`: `expires_in` como texto ou número → `now + expires_in`; ausente → 60 dias.
  - `TestAlerts`: `POST /station/v1.0/alertV2`, com `alertEndTime` nulo ou 0 → `EndedAt == nil`; `status: 1` → `EndedAt == nil`.
  - `TestMetrics`: chave desconhecida é ignorada; valor não numérico → `nil`; W → kW conforme `unit`.

- [ ] **Step 3: Ver falhar, implementar, ver passar.** `metrics.go` guarda a única tabela de chaves de `dataList` → campo, com este ponto de partida, a confirmar na Task 10: `DV1`/`DC1`/`DP1`, `DV2`/`DC2`/`DP2`, `AV1`/`AC1`/`APo_t1`, `PG_F1`, `AC_RDT_T1`. Os níveis de alerta partem de 0 `notice`, 1 `warning`, 2 `fault`; outro valor → `nil`.
Run: `go test -race ./internal/adapter/solarman` · Expected: FAIL, depois PASS

- [ ] **Step 4: Commit** `feat(api): map Solarman responses to the domain`

---

### Task 6: Busca com validade e leitores

**Files:** Create: `internal/usecase/{refresher,connection,plant_reader,curve_reader,energy_reader}.go`, `internal/usecase/fakes_test.go` e os testes correspondentes

**Interfaces:**
- Consumes: portas das Tasks 4 e 5.
- Produces:

```go
type Clock func() time.Time

func NewRefresher(clock Clock) *Refresher
type LoadSpec[T any] struct {
	Key   string
	Read  func(ctx context.Context) (*domain.Reading[T], error)
	Due   func(stored domain.Reading[T]) bool
	Fetch func(ctx context.Context) (domain.Reading[T], error) // Load sets FetchedAt
	Write func(ctx context.Context, r domain.Reading[T]) error
}
func Load[T any](ctx context.Context, r *Refresher, spec LoadSpec[T]) (domain.Reading[T], error)

type Connection struct { Token string; Plant domain.Plant; InverterSerial string }
func NewConnector(accounts AccountStore, plants PlantStore, clock Clock) *Connector
func (c *Connector) Current(ctx context.Context) (Connection, error) // ErrSessionExpired without a valid account

func (p *PlantReader) State(ctx context.Context) (domain.Reading[domain.PlantState], error)
func (c *CurveReader) Day(ctx context.Context, day domain.Date) (domain.Reading[domain.DayCurve], error)
func (e *EnergyReader) Days(ctx context.Context, month domain.Date) (domain.Reading[[]domain.EnergyPoint], error)
func (e *EnergyReader) Months(ctx context.Context, year int) (domain.Reading[[]domain.EnergyPoint], error)
func (e *EnergyReader) Years(ctx context.Context) (domain.Reading[[]domain.EnergyPoint], error)

func isNight(now time.Time, loc *time.Location) bool // 19:00–05:00
func dueAfterMeasurement(now time.Time, ttl time.Duration, f domain.Freshness, state domain.Reading[domain.PlantState]) bool
```

- [ ] **Step 1: Testes de `Load`:**

| Teste | Situação | Esperado |
|---|---|---|
| `TestLoadReturnsStoredWhenNotDue` | `Due` falso | `Fetch` não é chamado |
| `TestLoadFetchesAndWrites` | sem dado salvo | grava com `FetchedAt == clock()` |
| `TestLoadFallsBackToStored` | `Fetch` falha com `ErrSolarmanUnavailable` | dado salvo, `Stale`, `solarman_unavailable`, `FetchedAt` antigo |
| `TestLoadQuotaReason` | `ErrQuotaExhausted` | `Stale`, `quota_exhausted` |
| `TestLoadErrorWithoutStored` | falha sem dado salvo | devolve o erro |
| `TestLoadSessionExpiredPropagates` | `ErrSessionExpired` com dado salvo | devolve o erro, sem espera |
| `TestLoadBackoff` | falhas seguidas | novas buscas só após 1, 2, 5, 15 e 15 minutos; sucesso zera |
| `TestLoadCoalesces` | 10 chamadas simultâneas | 1 `Fetch` |
| `TestLoadSurvivesCallerCancel` | quem iniciou cancela o contexto | os demais recebem o valor, e ele é gravado |

- [ ] **Step 2: Testes dos leitores**, com relógio em 2026-12-29 e fuso de São Paulo:
  - `TestStateTTL`: às 10:00 vale o intervalo dos ajustes; às 20:00, 60 minutos.
  - `TestCurveReopenedAtNight`: última busca 14:00, última medição 18:42, agora 20:00 → 1 busca; às 21:00 → nenhuma.
  - `TestDependentIsStaleWhenStateIsStale`: estado `Stale` e validade vencida → nenhuma busca; leitura `Stale` com o mesmo motivo.
  - `TestDaysFetchesFromFirstOpenDay`: 1 a 27 fechados → busca de 28 a 29.
  - `TestDayClosesAfterLaterMeasurement`: medição às 06:10 do dia 29 → o dia 28 é gravado fechado; o 29, aberto.
  - `TestDaysStoresMissingDaysAsNull`: resposta vazia → todos os dias até hoje gravados com `nil`; a segunda leitura não busca.
  - `TestPastMonthClosedNeverRefetched`: novembro fechado → nenhuma busca.
  - `TestMonthsDerivesOpenMonth`: dezembro é a soma dos dias; a Solarman só recebe janeiro a novembro.
  - `TestYearsDerivesOpenYear`: o ano atual é a soma dos meses; a Solarman só recebe os anos anteriores, desde `StartedAt`.
  - `TestBeforeInstallation`: período anterior a `StartedAt` → itens `nil`, sem busca.

- [ ] **Step 3: Ver falhar, implementar, ver passar.** `Load` usa `singleflight` por `Key`, com `context.WithoutCancel` e limite de 25 s. `dueAfterMeasurement` é verdadeiro quando a validade passou **e** o estado tem medição posterior a `FetchedAt`. Validades: curva e energia, 15 minutos. O `Freshness` de energia usa o `FetchedAt` mais antigo entre os itens abertos, ou o mais recente se todos estiverem fechados.
Run: `go test -race ./internal/usecase` · Expected: FAIL, depois PASS

- [ ] **Step 4: Teste de cota.** `TestDailyBudget` simula 24 h, lendo estado, curva de hoje, dias do mês, inversor e alertas a cada minuto, com medição nova a cada 5 minutos entre 05:30 e 18:45. O número de buscas é ≤ 494, 326 e 270 para 5, 10 e 15 minutos. Ele fica pulado até a Task 8, que cria inversor e alertas.

- [ ] **Step 5: Commit** `feat(api): add on-demand refresh with fallback`

---

### Task 7: Login, sessões e ajustes

**Files:** Create: `internal/usecase/{login,sessions,settings}.go` e testes

**Interfaces:**
- Consumes: `SolarmanGateway`, `AccountStore`, `SessionStore`, `PlantStore`, `SettingsStore`, `Clock`.
- Produces:

```go
type IssuedSession struct { Token string; ExpiresAt time.Time }
func NewLogin(g SolarmanGateway, a AccountStore, s SessionStore, p PlantStore, clock Clock, allowedEmail string, stationID *int64) *Login
func (u *Login) Execute(ctx context.Context, email, password string) (IssuedSession, error)

func NewSessions(s SessionStore, a AccountStore, clock Clock) *Sessions
func (u *Sessions) Authenticate(ctx context.Context, token string) (domain.Session, error) // ErrSessionExpired
func (u *Sessions) Logout(ctx context.Context, token string) error
func (u *Sessions) RevokeAll(ctx context.Context) error

func NewSettings(s SettingsStore) *Settings
func (u *Settings) Get(ctx context.Context) (domain.Settings, error)
func (u *Settings) Update(ctx context.Context, s domain.Settings) (domain.Settings, error)
```

- [ ] **Step 1: Testes:**
  - `TestLoginRejectsOtherEmailWithoutCallingSolarman`: outro e-mail → `ErrInvalidCredentials`, nenhuma chamada. `" ME@Example.com "` equivale a `me@example.com`.
  - `TestLoginStoresOnlyHash`: `Token` tem 43 caracteres base64url (32 bytes aleatórios); o store recebe `sha256(token)`, e `ExpiresAt` é o do token da Solarman.
  - `TestFirstLoginSavesPlant`: primeira usina por padrão; com `stationID`, a indicada; sem usina ou `stationID` inexistente → `ErrNoPlant`, e nada é gravado.
  - `TestSecondLoginKeepsFirstSession`: duas sessões válidas; sair de uma mantém a outra; `ListPlants` não é chamado de novo.
  - `TestAuthenticateExpired`: `ExpiresAt == now` → `ErrSessionExpired`; token desconhecido ou vazio → `ErrSessionExpired`.
  - `TestRevokeAllAfterPasswordChange`: depois de `RevokeAll`, as duas sessões devolvem `ErrSessionExpired`.

- [ ] **Step 2: Ver falhar, implementar, ver passar.** `Login` apaga as sessões vencidas ao criar uma nova. Run: `go test -race ./internal/usecase` · Expected: FAIL, depois PASS

- [ ] **Step 3: Commit** `feat(api): add login, sessions and settings`

---

### Task 8: Casos de uso das telas

**Files:** Create: `internal/usecase/{overview,generation,inverter,alerts}.go` e testes

**Interfaces:**
- Consumes: leitores da Task 6, `SettingsStore`, `SnapshotStore`, `SolarmanGateway`.
- Produces:

```go
type Overview struct {
	Status domain.PlantStatus
	Plant  domain.Plant
	State  domain.Reading[domain.PlantState]
	Curve  domain.Reading[domain.DayCurve]
	Today, Month EnergySummary
	MonthSavings, TotalEnergyKWh *float64
	TariffPerKWh float64
}
type EnergySummary struct { EnergyKWh, ChangeRatio *float64; Freshness domain.Freshness }
func (u *GetOverview) Execute(ctx context.Context) (Overview, error)

type GenerationReport struct {
	Period domain.Period
	Date   domain.Date
	Energy *domain.Reading[[]domain.EnergyPoint] // nil for PeriodDay
	Curve  *domain.Reading[domain.DayCurve]      // only for PeriodDay
	TotalKWh, AverageKWh, PreviousTotalKWh, Savings *float64
	Best, Worst *domain.EnergyPoint
}
func (u *GetGeneration) Execute(ctx context.Context, p domain.Period, rawDate string) (GenerationReport, error)

type InverterReport struct { Status domain.PlantStatus; Collector domain.DeviceState; Reading domain.Reading[domain.InverterReading] }
func (u *GetInverter) Execute(ctx context.Context) (InverterReport, error)

type AlertsReport struct { Month domain.Date; List domain.Reading[domain.AlertList] }
func (u *GetAlerts) Execute(ctx context.Context, rawMonth string) (AlertsReport, error)
```

- [ ] **Step 1: Testes de `GetOverview`**, em 2026-12-29:
  - `TestOverviewTodayComparesSameTime`: integral de hoje 3.0 até a última amostra e de ontem 2.5 até o mesmo horário → `ChangeRatio` 0.2; `EnergyKWh` é o valor da Solarman, não a integral.
  - `TestOverviewMonthComparesSameDay`: dezembro 1–29 contra novembro 1–29. Em 31/12, contra novembro inteiro.
  - `TestOverviewWithoutHistory`: ontem, mês anterior ou total ausentes, ou com `ErrSolarmanUnavailable` → os campos derivados ficam `nil`, sem erro. `ErrSessionExpired` sempre é devolvido.
  - `TestOverviewSavings`: 512 kWh e tarifa 0.95 → 486.40.

- [ ] **Step 2: Testes de `GetGeneration`:**
  - Mês: total, `PreviousTotalKWh` do mês anterior inteiro, `AverageKWh` = total ÷ itens não nulos, `Best` com qualquer item, `Worst` só entre dias fechados (hoje, ainda pela metade, não é o pior dia).
  - Dia: `Curve` preenchida, `Energy` nula, `TotalKWh` do próprio dia, anterior = véspera, média, melhor e pior nulos.
  - `total`: itens por ano, sem período anterior.
  - Data futura → `ErrInvalidPeriod`, nenhuma chamada. Antes da instalação → itens `nil`, nenhuma chamada.

- [ ] **Step 3: Testes de `GetInverter` e `GetAlerts`:**
  - Inversor: validade igual ao intervalo dos ajustes, com `dueAfterMeasurement`; snapshot `inverter`; o coletor vem do estado da usina.
  - `TestAlertsCurrentMonthIncludesOpenFromBefore`: uma única busca, do primeiro dia do mês anterior até hoje; o resultado traz os iniciados no mês atual e os antigos com `EndedAt == nil`.
  - `TestAlertsWithoutNewMeasurement`: às 14:00, com o coletor parado desde 10:00, a validade de 30 minutos basta para buscar. À noite, vale `dueAfterMeasurement`.
  - `TestAlertsLocked`: `ErrCapabilityLocked` → `Available: false`, sem erro, e nova tentativa só depois de 6 horas.
  - Mês passado já fechado não é buscado de novo. Alertas em ordem do mais novo para o mais antigo.

- [ ] **Step 4: Ver falhar, implementar, ver passar**, e ativar `TestDailyBudget`. Run: `go test -race ./internal/usecase` · Expected: FAIL, depois PASS, sem testes pulados

- [ ] **Step 5: Commit** `feat(api): add overview, generation, inverter and alerts`

---

### Task 9: HTTP, inicialização e Docker

**Files:** Create: `internal/adapter/httpapi/{router,session_middleware,origin_middleware,problem,handlers,mapping}.go`, `cmd/api/serve.go`, `Dockerfile`, `compose.yaml`, `.env.example` · Test: `internal/adapter/httpapi/*_test.go`

**Interfaces:**
- Consumes: casos de uso das Tasks 7 e 8; `gen` da Task 1.
- Produces:

```go
type Deps struct {
	Login interface{ Execute(ctx context.Context, email, password string) (usecase.IssuedSession, error) }
	Sessions   SessionService    // Authenticate, Logout, RevokeAll
	Settings   SettingsService   // Get, Update
	Overview   OverviewService   // Execute
	Generation GenerationService // Execute
	Inverter   InverterService   // Execute
	Alerts     AlertsService     // Execute
	Ping           func(ctx context.Context) error
	AllowedOrigins []string
	CookieSecure   bool
	InverterName   *string
	Logger         *slog.Logger
}
func NewRouter(d Deps) (http.Handler, error)
```

- [ ] **Step 1: Teste de contrato.** Um helper envia a requisição ao router com casos de uso falsos e valida a resposta com `openapi3filter.ValidateResponse` contra `gen.GetSpec()`. Cobrir o caso de sucesso das nove operações, com todos os campos opcionais nulos e com todos preenchidos.

- [ ] **Step 2: Testes de sessão e segurança:**

| Teste | Esperado |
|---|---|
| `TestWebLoginSetsCookie` | 201, `token` nulo; cookie `zenite_session` com `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/` e `Expires` igual a `expiresAt` |
| `TestMobileLoginReturnsToken` | 201, `token` preenchido, sem `Set-Cookie` |
| `TestCookieSecureFalse` | cookie sem `Secure` |
| `TestAuthenticatesByCookieAndBearer` | 200 nos dois; com ambos, vale o bearer |
| `TestMissingSession` | 401 `session_expired` em todas as rotas, menos `POST /v1/sessions` e `/healthz` |
| `TestLogoutClearsCookie` | 204, cookie com `Max-Age=0` |
| `TestUnknownOriginRejected` | `PUT /v1/settings` com `Origin: https://evil.example` → 403 `origin_not_allowed`; sem `Origin` → aceito |
| `TestCORSPreflight` | origem permitida → `Access-Control-Allow-Credentials: true` e a origem exata, nunca `*` |
| `TestLoginRateLimit` | a sexta tentativa no mesmo minuto e IP → 429 `too_many_attempts` |
| `TestExpiredSolarmanTokenRevokesSessions` | caso de uso devolve `ErrSessionExpired` → 401 e `RevokeAll` chamado |
| `TestUnknownTokenDoesNotRevoke` | token desconhecido no middleware → 401 e `RevokeAll` **não** chamado |

- [ ] **Step 3: Testes de erro.** Formato `application/problem+json`, com `code` e status da tabela da spec: `ErrInvalidCredentials` 401, `ErrSessionExpired` 401, `ErrInvalidPeriod` e corpo fora do contrato 400 `invalid_request`, `ErrSolarmanUnavailable` e `ErrNoPlant` 502, `ErrQuotaExhausted` 503. Erro inesperado → 500 `internal_error`, sem o texto do erro na resposta, mas no log. `/healthz`: 200 com `Ping` ok, 503 com falha.

- [ ] **Step 4: Ver falhar, implementar, ver passar.** Ordem dos middlewares: request id, log, recover, CORS, origem, sessão, `nethttpmiddleware.OapiRequestValidatorWithOptions` (com `openapi3filter.NoopAuthenticationFunc` e `DoNotValidateServers`). O log registra método, rota, status e duração; nunca corpo, cookie ou `Authorization`. O IP do limite vem de `RemoteAddr`.
Run: `go test -race ./internal/adapter/httpapi` · Expected: FAIL, depois PASS

- [ ] **Step 5: Ligar `api serve`.** Monta tudo em `serve.go`, liga `BeforeRequest` ao `CallCounter` (dia em UTC; login usa `Record`, o resto `Reserve`) e encerra em SIGINT/SIGTERM com 10 s para concluir requisições.

- [ ] **Step 6: Docker.** `Dockerfile` em dois estágios (`golang:1.27-alpine` e `gcr.io/distroless/static-debian12:nonroot`), `CGO_ENABLED=0`. `compose.yaml`: `db` (`postgres:18-alpine`, volume em `/var/lib/postgresql`, healthcheck, sem porta publicada), `migrate` (depende de `db` saudável) e `api` (depende de `migrate` concluído, porta 8080). `.env.example` lista as variáveis da spec sem valores secretos.

- [ ] **Step 7: Verificar de ponta a ponta.** Com `.env` de valores fictícios:
Run: `docker compose up --build -d --wait && curl -i localhost:8080/healthz && curl -i localhost:8080/v1/overview && docker compose down`
Expected: `200` e `401` com `"code":"session_expired"`. Rodar também `docker compose run --rm api probe -h`, que mostra a ajuda.

- [ ] **Step 8: Commit** `feat(api): expose the HTTP API and Docker setup`

---

### Task 10: Dados reais

**Depende das respostas que o usuário gravou na Task 2.**

**Files:** Create: `internal/adapter/solarman/testdata/recorded/*.json`, `recorded_test.go` · Modify: `metrics.go`, `gateway.go`

- [ ] **Step 1: Conferir os arquivos gravados.** Procurar e-mail, serial, endereço e coordenadas antes de qualquer `git add`. Se algo aparecer, corrigir `Sanitize`, acrescentar o caso ao teste e pedir nova gravação.

- [ ] **Step 2: `TestRecordedResponses`.** Cada arquivo passa pelo gateway sem erro. Conferir com o usuário, no app da Solarman, potência, energia do dia e tensões; fixar esses valores no teste.

- [ ] **Step 3: Corrigir as suposições** da spec marcadas com [verificar]: unidade de `generationPower`, campos do token, valores de `networkStatus`, chaves de `dataList` e níveis de alerta. Atualizar a spec com o que foi confirmado.

- [ ] **Step 4: Teste real com o usuário.** Com o `.env` dele: `docker compose up --build`, login e uma chamada a cada rota. Depois, trocar `SOLARMAN_BASE_URL` por um endereço inválido, reiniciar a API e confirmar `stale: true` nas rotas já consultadas, passada a validade.

- [ ] **Step 5: Commit** `feat(api): align Solarman mapping with recorded data`

---

### Task 11: Documentação

**Files:** Create: `docs/README.md`, `docs/out-of-scope.md`, `docs/architecture/{README,overview,api-layers,solarman,quota-and-cache}.md`, `docs/architecture/decisions/{README,0001-server-holds-solarman-credentials,0002-contract-first-api,0003-postgresql-sqlc-sql-migrate}.md`, `docs/api/{README,authentication,database}.md`, `docs/development/{README,setup,environment,testing}.md` · Modify: `README.md`

- [ ] **Step 1: Escrever os arquivos.** No máximo 80 linhas cada, com links relativos; todo diretório tem `README.md` como índice. Os ADRs trazem contexto, decisão, alternativas e consequências, a partir da spec. `environment.md` cobre todas as variáveis. `out-of-scope.md` lista os itens de "Fora desta etapa" e a mudança do texto "cerca de 160" em Ajustes.

- [ ] **Step 2: Verificar.** Seguir `setup.md` em um clone limpo, em pasta temporária.
Run: `find docs -name '*.md' -not -path '*/superpowers/*' | xargs wc -l` e `pnpm install --frozen-lockfile && pnpm turbo lint test build`
Expected: nenhum arquivo acima de 80 linhas; todas as tarefas com sucesso

- [ ] **Step 3: Commit** `docs: document the API foundation`
