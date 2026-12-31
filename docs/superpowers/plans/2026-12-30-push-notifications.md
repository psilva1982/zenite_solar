# Push Notifications Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Enviar ao "Zênite" no Android a produção do dia, às 20h, e o resumo do mês, às 7h do dia 1, sem ninguém abrir o app.

**Architecture:** Uma rotina dentro da API roda a cada minuto e compara o que já deveria ter saído com o que está registrado no PostgreSQL. `NoticeWriter` lê os números e escreve os textos. `Notifier` decide, envia ao Expo por HTTP e registra. O app registra o próprio token na sessão atual e abre o Histórico quando alguém toca no aviso.

**Tech Stack:** Go 1.27, chi, oapi-codegen, pgx, sqlc, sql-migrate, Expo Push API, Expo SDK 58, `expo-notifications` ~58.1.12, Orval.

**Spec:** `docs/superpowers/specs/2026-12-30-push-notifications-design.md`

## Global Constraints

- Regras do repositório em `CLAUDE.md`. Serena para navegar no código, Context7 antes de usar uma biblioteca.
- Commits sem `Co-Authored-By`. Nenhum push sem pedido do usuário. **O repositório é público.**
- Código, nomes e comentários em inglês. Textos dos avisos em português, copiados da tabela "Os textos" da spec.
- Nenhuma dependência nova em Go. No app, só `expo-notifications`. Nenhuma variável de ambiente nova. `deploy/compose.yaml` não muda.
- `domain` não importa `usecase` nem `adapter`; `usecase` não importa `adapter`. Interfaces em `ports.go`.
- Testes com relógio falso, sem `time.Sleep`, sem chamar a Solarman nem o Expo reais.
- O token do celular nunca aparece em log, erro, resposta ou documento. O campo `message` dos erros do Expo contém o token: usar só `details.error`.
- Horários no fuso da usina. Dia: das 20:00 à meia-noite, limite 21:30. Mês: dia 1, das 7:00 à meia-noite, limite 12:00. Novas tentativas de um aviso incompleto a cada 5 minutos.
- Documentos em inglês, até 80 linhas. Comandos da API rodam em `apps/api`; os do app, em `apps/mobile`.

## Review Focus

1. A rotina começa às 23:59 e o Expo só responde depois da meia-noite: "Hoje" não pode chegar no dia seguinte. → Task 6
2. O inversor queima e o coletor continua enviando: "Hoje: 0,0 kWh", 100% abaixo, e não "sem dados". → Task 5
3. A mesma pessoa entra de novo, reinstala o app ou recebe um token novo: um aviso só por aparelho. → Task 3
4. O Expo responde 200 com uma página, ou com menos *tickets* que celulares: vale como falha, sem `panic` e sem registro. → Task 4
5. Alguém toca no aviso com o Histórico já aberto em outro período, ou logo depois de usar as setas: abre o período do aviso. → Task 10

## Estrutura de arquivos

```
apps/api/internal/domain/      energy.go (AverageEnergy)  notice.go
apps/api/internal/usecase/     ports.go  notice_text.go  notice_writer.go  notifier.go
                               energy_reader.go (AskDays)  sessions.go
apps/api/internal/adapter/     expo/client.go  postgres/{push_device_store,notice_store}.go
                               postgres/migrations/0002_push_notices.sql  postgres/queries/{push_devices,notices}.sql
apps/api/cmd/api/              serve.go  notices.go (o laço de um minuto)
packages/api-contract/         openapi.yaml
packages/core/src/             repositories/push-device-repository.ts  session/session-controller.ts
apps/mobile/                   app.config.ts  assets/notification-icon.png  scripts/check-google-services.js
apps/mobile/src/notices/       push-registration.ts  push-registration.android.ts
                               use-push-registration.ts  use-notice-tap.ts
apps/mobile/src/navigation/    use-history-selection.ts  root-navigator.tsx
```

---

### Task 1: Números e textos

**Files:**
- Create: `apps/api/internal/domain/notice.go`, `apps/api/internal/usecase/notice_text.go`, `apps/api/internal/usecase/notice_text_test.go`
- Modify: `apps/api/internal/domain/energy.go`, `apps/api/internal/domain/energy_test.go`

**Interfaces:**
- Produces, em `domain`:

```go
type NoticeKind string

const (
	NoticeDaily   NoticeKind = "daily"
	NoticeMonthly NoticeKind = "monthly"
	NoticeAccess  NoticeKind = "access"
)

// Notice is a message for the phones. Period is the day, or the first day of the month, and is zero for the access.
type Notice struct {
	Kind        NoticeKind
	Period      Date
	Title, Body string
	ExpiresAt   time.Time
}

// AverageEnergy ignores what is missing and what is zero. It returns nil when nothing is left.
func AverageEnergy(points []EnergyPoint) *float64
```

- Produces, em `usecase` (não exportados):

```go
type noticeText struct{ title, body string }

type dailyFigures struct {
	energy, average *float64   // average is nil when there is no comparison
	stoppedAt       *time.Time // last measurement, when the collector stopped today
}

type monthlyFigures struct {
	month           domain.Date
	energy, average *float64
	years           []int // the ones in the average, in order
	missingDays     int
	stoppedAt       *time.Time
}

func dailyText(f dailyFigures, loc *time.Location) noticeText
func monthlyText(f monthlyFigures, loc *time.Location) noticeText
func silentCollectorText(title string, measuredAt *time.Time, loc *time.Location) noticeText
func unreadText(title string) noticeText
func missingDailyTitle() string                    // "Sem a produção de hoje"
func missingMonthlyTitle(month domain.Date) string // "Sem o resumo de janeiro"
func accessText() noticeText
```

- [ ] **Step 1: Testes que falham.** `TestAverageEnergy` em `domain`: `{4, nil, 0, 8}` dá 6; `{nil, 0}` e lista vazia dão nil. `TestNoticeTexts` em `usecase`, uma linha por caso:

| Entrada | Título | Corpo |
|---|---|---|
| dia 9.4, média 8.4 | `Hoje: 9,4 kWh` | `12% acima da média dos últimos 30 dias (8,4 kWh)` |
| dia 7.6, média 8.7 | `Hoje: 7,6 kWh` | `13% abaixo da média dos últimos 30 dias (8,7 kWh)` |
| dia 8.4, média 8.42 | `Hoje: 8,4 kWh` | `Igual à média dos últimos 30 dias` |
| dia 0, média 8.4 | `Hoje: 0,0 kWh` | `100% abaixo da média dos últimos 30 dias (8,4 kWh)` |
| dia 9.4, sem média | `Hoje: 9,4 kWh` | vazio |
| dia 4.1, parou 12:10 | `Hoje, até 12:10: 4,1 kWh` | `O coletor parou de enviar dados. Confira o Wi-Fi de casa.` |
| coletor mudo desde 29/12 12:10 | `Sem a produção de hoje` | `O coletor não envia dados desde 29/12 às 12:10. Confira o Wi-Fi de casa.` |
| coletor sem nenhuma medição | `Sem a produção de hoje` | `O coletor não envia dados. Confira o Wi-Fi de casa.` |
| `unreadText` do dia | `Sem a produção de hoje` | `Não consegui ler os dados da Solarman. Veja mais tarde no app.` |
| janeiro 372, média 351, 2024 a 2026 | `Janeiro: 372 kWh` | `6% acima da média dos janeiros de 2024 a 2026 (351 kWh)` |
| idem, anos 2025 e 2026 | `Janeiro: 372 kWh` | `6% acima da média dos janeiros de 2025 e 2026 (351 kWh)` |
| idem, anos 2023, 2025 e 2026 | `Janeiro: 372 kWh` | `6% acima da média dos janeiros de 2023, 2025 e 2026 (351 kWh)` |
| idem, só 2026 | `Janeiro: 372 kWh` | `6% acima de janeiro de 2026 (351 kWh)` |
| 351, média 351, 2024 a 2026 | `Janeiro: 351 kWh` | `Igual à média dos janeiros de 2024 a 2026` |
| 351, média 351, só 2026 | `Janeiro: 351 kWh` | `Igual a janeiro de 2026` |
| 350, parou 31/01 12:10, 1 dia faltando | `Janeiro, até 31/01 às 12:10: 350 kWh` | `O coletor parou de enviar dados. Confira o Wi-Fi de casa.` |
| 350, 2 dias faltando | `Janeiro: 350 kWh` | `2 dias sem dados ou sem produção, por isso não há comparação.` |
| 350, 1 dia faltando | `Janeiro: 350 kWh` | `1 dia sem dados ou sem produção, por isso não há comparação.` |
| `accessText` | `Entre de novo no Zênite` | `Seu acesso venceu e os avisos estão parados.` |

  Um segundo teste, `TestNoticeEnergyMatchesTheApp`, com os limites de `formatEnergy` em `packages/core/src/formats/numbers.ts`: 0 → `0,0 kWh`, 99.94 → `99,9 kWh`, 99.96 → `100 kWh`, 1234.4 → `1.234 kWh`, 12345 → `12,3 MWh`. Um terceiro percorre os doze meses: `janeiros`, `fevereiros`, `marços`, `abris`, `maios`, `junhos`, `julhos`, `agostos`, `setembros`, `outubros`, `novembros`, `dezembros`.

- [ ] **Step 2: Rodar.** `go test ./internal/domain ./internal/usecase -run 'Average|Notice'`. Esperado: não compila.

- [ ] **Step 3: Implementar.** Porcentagem com `domain.ChangeRatio`, arredondada para inteiro. "a" entre anos seguidos quando são três ou mais; nos outros casos, lista com vírgulas e "e". Números com `strconv`, sem `x/text`.

- [ ] **Step 4: Rodar de novo.** Esperado: PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(api): write the texts of the production notices"`

---

### Task 2: Perguntar os dias à Solarman

**Files:**
- Modify: `apps/api/internal/usecase/energy_reader.go`
- Test: `apps/api/internal/usecase/readers_test.go`

**Interfaces:**
- Produces:

```go
// DaysAnswer is what Solarman says now about the days of a month.
type DaysAnswer struct {
	Points  []domain.EnergyPoint // every day, up to today. One that was left out keeps what was stored
	Omitted []domain.Date        // days that can still change and are not in the answer
}

// AskDays asks for the days that can still change, even if what is stored is valid, and stores the answer. It never
// returns old data in place of a failure.
func (e *EnergyReader) AskDays(ctx context.Context, month domain.Date) (DaysAnswer, error)
```

- [ ] **Step 1: Testes que falham,** com `newWorld`:
  - `TestAskDaysIgnoresTheValidity`: dias guardados há um minuto; `AskDays` chama `day 2026-12-…` assim mesmo, e um valor novo vai para `w.energies`.
  - `TestAskDaysTellsWhatWasLeftOut`: 4,1 guardado para hoje ao meio-dia e a resposta sem hoje; `Omitted == [hoje]` e o ponto de hoje continua 4,1.
  - `TestAskDaysSkipsClosedDays`: mês inteiro fechado; nenhuma chamada, `Omitted` vazio.
  - `TestAskDaysFailsInsteadOfOldData`: dias guardados e `failing["day"] = domain.ErrSolarmanUnavailable`; o erro é esse. Outra chamada 30 segundos depois não chega à Solarman.
  - `TestAskDaysNeedsAFreshState`: `failing["state"]` com um estado vencido guardado; o erro é `ErrSolarmanUnavailable`.
  - Dias anteriores à instalação nunca entram em `Omitted`.

- [ ] **Step 2: Rodar.** `go test ./internal/usecase -run TestAskDays`. Esperado: não compila.

- [ ] **Step 3: Implementar** com `Load`, chave própria `ask:day:<primeiro dia>` e `Read` que devolve nil, para herdar as esperas do `Refresher` sem cair no valor antigo. Começar no primeiro dia aberto. Reusar `storedWindow`, `completePoints`, `settle` e `Upsert`. Em `Omitted`, só entra o dia ausente da resposta que `settle` deixou aberto.

- [ ] **Step 4: Rodar** o pacote inteiro com `go test -race ./internal/usecase`. Esperado: PASS, com os testes antigos sem mudança.

- [ ] **Step 5: Commit.** `git commit -m "feat(api): ask Solarman for the open days of a month"`

---

### Task 3: Celulares e avisos no banco

**Files:**
- Create: `migrations/0002_push_notices.sql`, `queries/push_devices.sql`, `queries/notices.sql`, `push_device_store.go`, `notice_store.go`, `push_test.go`, todos em `apps/api/internal/adapter/postgres/`
- Modify: `apps/api/internal/usecase/ports.go`, `apps/api/internal/adapter/postgres/main_test.go` (interfaces e `resetDatabase`), `apps/api/internal/adapter/postgres/gen/` (gerado)

**Interfaces:**
- Produces, em `usecase/ports.go`:

```go
// PushDevice is a phone that gets notices.
type PushDevice struct {
	PushToken    string
	SessionValid bool
}

// PushDeviceStore keeps the phones. They outlive their session, to be told that it ended.
type PushDeviceStore interface {
	// Register leaves one phone per session and one session per phone.
	Register(ctx context.Context, sessionHash []byte, pushToken string, at time.Time) error
	List(ctx context.Context, now time.Time) ([]PushDevice, error)
	Remove(ctx context.Context, pushToken string) error
	RemoveOfSession(ctx context.Context, sessionHash []byte) error
}

// PushTicket is a message that the push service accepted and may still fail to deliver.
type PushTicket struct {
	ID, PushToken string
	SentAt        time.Time
}

type NoticeStore interface {
	WasSent(ctx context.Context, kind domain.NoticeKind, period domain.Date) (bool, error)
	SaveSent(ctx context.Context, n domain.Notice, at time.Time) error
	SaveTickets(ctx context.Context, tickets []PushTicket) error
	Tickets(ctx context.Context, sentUntil time.Time) ([]PushTicket, error)
	ForgetTickets(ctx context.Context, ids []string) error
}
```

- [ ] **Step 1: Migração.** Só tabelas novas. Sem chave estrangeira para `sessions`, porque o celular sobrevive à sessão.

```sql
-- +migrate Up
CREATE TABLE push_devices (
    push_token text PRIMARY KEY,
    session_hash bytea NOT NULL UNIQUE,
    registered_at timestamptz NOT NULL
);
CREATE TABLE notices (
    kind text NOT NULL CHECK (kind IN ('daily', 'monthly')),
    period date NOT NULL,
    title text NOT NULL,
    sent_at timestamptz NOT NULL,
    PRIMARY KEY (kind, period)
);
CREATE TABLE push_tickets (
    id text PRIMARY KEY,
    push_token text NOT NULL,
    sent_at timestamptz NOT NULL
);

-- +migrate Down
DROP TABLE push_tickets, notices, push_devices;
```

- [ ] **Step 2: Testes que falham** em `push_test.go`:
  - `TestPushDeviceFollowsTheSession`: registrado com sessão válida → `SessionValid` verdadeiro; depois de `DeleteAll` das sessões, e também depois do vencimento, continua na lista com falso.
  - `TestRegisterAgainKeepsOnePhone`: mesmo token em outra sessão → uma linha, da sessão nova. Token novo na mesma sessão → uma linha, com o token novo. Token do aparelho A registrado na sessão do aparelho B → uma linha.
  - `TestRemovePushDevice`: por token e por sessão; remover o que não existe não é erro.
  - `TestNoticeIsSentOnce`: `WasSent` falso, `SaveSent`, verdadeiro; outro período e outro tipo continuam falsos; `SaveSent` repetido não é erro.
  - `TestTickets`: `Tickets(sentUntil)` traz só os enviados até a hora, e `ForgetTickets` os apaga.

- [ ] **Step 3: Rodar.** `go test ./internal/adapter/postgres`. Esperado: não compila.

- [ ] **Step 4: Implementar.** Consultas em SQL, `pnpm generate`, e os dois *stores* no estilo de `session_store.go`. `Register` apaga a linha da sessão e insere com `ON CONFLICT (push_token) DO UPDATE`, em uma transação. Os erros dizem a operação, nunca o token.

- [ ] **Step 5: Rodar** `go test -race ./internal/adapter/postgres` e `pnpm lint`. Esperado: PASS e código gerado em dia.

- [ ] **Step 6: Commit.** `git commit -m "feat(api): store the phones and the notices already sent"`

---

### Task 4: Cliente do Expo

**Files:**
- Create: `apps/api/internal/adapter/expo/client.go`, `apps/api/internal/adapter/expo/client_test.go`
- Modify: `apps/api/internal/usecase/ports.go`

**Interfaces:**
- Produces, em `usecase/ports.go`:

```go
// PushOutcome is what the push service says about the message of one phone.
type PushOutcome struct {
	TicketID     string // empty when the message was refused
	Unregistered bool   // the app is no longer on the phone
	Problem      string // code of any other refusal, such as "MismatchSenderId"
}

type PushSender interface {
	// Send returns one outcome per phone, in the same order.
	Send(ctx context.Context, n domain.Notice, pushTokens []string) ([]PushOutcome, error)
	// Receipts returns only the ones that are ready.
	Receipts(ctx context.Context, ticketIDs []string) (map[string]PushOutcome, error)
}
```

- Produces, em `expo`: `const BaseURL = "https://exp.host/--/api/v2/push"` e `func NewClient(baseURL string, httpClient *http.Client, clock func() time.Time) *Client`.

- [ ] **Step 1: Testes que falham,** com `httptest.Server`:
  - `TestSendWritesTheMessage`: `POST /send` com uma lista, uma mensagem por token. Aviso do dia 30/12/2026 às 20:00, que vence à meia-noite:

```json
{"to":"ExponentPushToken[a]","title":"Hoje: 9,4 kWh","body":"12% acima da média dos últimos 30 dias (8,4 kWh)",
 "channelId":"daily","tag":"daily-2026-12-30","priority":"high","ttl":14400,
 "data":{"period":"day","date":"2026-12-30"}}
```

  - O do mês leva `channelId` `monthly`, `tag` `monthly-2026-12` e `data` `{"period":"month","date":"2026-12"}`. O de acesso leva `channelId` e `tag` `access` e não tem `data`. Sem corpo, `body` não é enviado.
  - `TestSendReadsTheTickets`: `ok` dá `TicketID`; `DeviceNotRegistered` dá `Unregistered`; outro código em `details.error` dá `Problem`; `status: error` sem `details` dá `Problem: "unknown"`.
  - `TestSendFails`: servidor fora, status 500, `{"errors":[…]}`, página HTML com 200 e menos *tickets* que tokens. Sempre erro, sempre sem o token no texto.
  - `TestReceipts`: `POST /getReceipts` com `{"ids":[…]}`; o que ainda não está pronto não aparece no mapa.

- [ ] **Step 2: Rodar.** `go test ./internal/adapter/expo`. Esperado: não compila.

- [ ] **Step 3: Implementar.** Limite de 10 segundos por pedido e de 1 MiB por resposta. Até 100 mensagens e 1000 recibos por pedido, os máximos do Expo; acima disso, erro.

- [ ] **Step 4: Rodar** com `-race`. Esperado: PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(api): send messages through the Expo push service"`

---

### Task 5: Escrever os avisos

**Files:**
- Create: `apps/api/internal/usecase/notice_writer.go`, `apps/api/internal/usecase/notice_writer_test.go`

**Interfaces:**
- Consumes: Tasks 1 e 2; `PlantReader.State`, `EnergyReader.Days`, `EnergyReader.Months`, `domain.DeriveStatus`, `Plant.SolarWindow`, `measuredSince`, `staleReason`.
- Produces:

```go
// NoticeWriter reads the figures of a notice and puts them into words.
type NoticeWriter struct{ /* connector, plant, energies, clock */ }

func NewNoticeWriter(connector *Connector, plant *PlantReader, energies *EnergyReader, clock Clock) *NoticeWriter

// Daily and Monthly return nil while something that may still come is missing. In the last try they write what there
// is. The error is never a failure of Solarman, except domain.ErrSessionExpired.
func (w *NoticeWriter) Daily(ctx context.Context, day domain.Date, isLastTry bool) (*domain.Notice, error)
func (w *NoticeWriter) Monthly(ctx context.Context, month domain.Date, isLastTry bool) (*domain.Notice, error)
```

- [ ] **Step 1: Testes do dia que falham.** Relógio em `at(30, 20, 0)`, última medição às 18:40, 8,4 kWh por dia de 30/11 a 29/12 e 9,4 em 30/12:
  - `TestDailyNotice`: `Hoje: 9,4 kWh` e `12% acima da média dos últimos 30 dias (8,4 kWh)`; vence em `at(31, 0, 0)`. Com novembro já guardado e fechado, as chamadas são só `state` e `day`.
  - `TestDailyAverageCrossesThreeMonths`: hoje é 01/03/2027; os 30 dias vão de 30/01 a 28/02. Janeiro com 10 e fevereiro com 4 dá média 4,4.
  - `TestDailyAverageIgnoresEmptyDays`: um dia ausente e um com 0 não mudam a média, e não atrasam o aviso.
  - `TestDailyZeroIsReal`: hoje 0 com o coletor enviando → `Hoje: 0,0 kWh`, 100% abaixo.
  - `TestDailyCollectorStoppedToday`: última medição 12:10, 4,1 kWh → `Hoje, até 12:10: 4,1 kWh`, sem ler a média.
  - `TestDailyCollectorSilentSinceBefore`: última medição ontem → `Sem a produção de hoje` com o texto do coletor, sem nenhuma chamada `day`, mesmo sem ser a última tentativa.
  - `TestDailyWaitsForToday`: 4,1 guardado ao meio-dia e a resposta sem hoje → nil; na última tentativa, `unreadText`, nunca 4,1.
  - `TestDailyWaitsForTheComparison`: novembro nunca lido e falhando → nil, sem chamar dezembro; na última tentativa, `Hoje: 9,4 kWh` com corpo vazio. O mesmo quando novembro responde vazio.
  - `TestDailyUnread`: para `ErrSolarmanUnavailable` e `ErrQuotaExhausted`, nil; na última tentativa, `unreadText`.
  - `TestWriterReportsARefusedToken`: `ErrSessionExpired` chega a quem chamou.

- [ ] **Step 2: Testes do mês que falham.** Relógio em `at(32, 7, 0)` (01/01/2027), última medição às 6:50, 12 kWh por dia em dezembro, 340 em 12/2024 e 362 em 12/2025:
  - `TestMonthlyNotice`: `Dezembro: 372 kWh` e `6% acima da média dos dezembros de 2024 e 2025 (351 kWh)`; vence 72 horas depois.
  - `TestMonthlySkipsTheInstallationMonth`: março de 2027 se compara só com 2025 e 2026, porque a usina do `newWorld` começou em 10/03/2024.
  - `TestMonthlySleepingInverter`: às 7:00, última medição em `at(31, 18, 40)` → o texto é o completo.
  - `TestMonthlyCollectorStopped`: última medição em `at(31, 12, 10)` → `Dezembro, até 31/12 às 12:10: …`, sem esperar pelos dias que faltam. Última medição em novembro e nenhum dia com dados → `Sem o resumo de dezembro`, com o texto do coletor.
  - `TestMonthlyWaitsForMissingDays`: dois dias abertos ausentes → nil; na última tentativa, `2 dias sem dados ou sem produção, por isso não há comparação.`
  - `TestMonthlyWaitsForEveryYear`: 2024 lido e 2025 falhando → nil; na última tentativa, só o número. Nunca a média de um ano só.
  - `TestMonthlyWithoutPreviousYears`: usina instalada em 2026 → sai logo, com corpo vazio.

- [ ] **Step 3: Rodar.** `go test ./internal/usecase -run 'Daily|Monthly|Writer'`. Esperado: não compila.

- [ ] **Step 4: Implementar.**
  - **Dia:** estado → coletor → meses anteriores da média com `Days` → `AskDays` do mês atual, que também dá os outros dias da média. A comparação vem antes de `AskDays` para não repetir essa chamada enquanto ela falha.
  - **Mês:** estado → `AskDays` do mês → coletor, pela janela de sol do último dia → dias que faltam → anos com `Months`.
  - Um mês ou ano da comparação não foi lido se veio erro de `staleReason`, `Freshness.Stale`, ou se nenhum ponto pedido tem valor e algum está aberto. Um período vazio e fechado só fica fora da média.
  - Sem `StartedAt`, olhar até `yearsWithoutStartDate` anos para trás.

- [ ] **Step 5: Rodar** o pacote com `-race`. Esperado: PASS.

- [ ] **Step 6: Commit.** `git commit -m "feat(api): build the daily and monthly notices"`

---

### Task 6: Decidir, enviar e registrar

**Files:**
- Create: `apps/api/internal/usecase/notifier.go`, `apps/api/internal/usecase/notifier_test.go`
- Modify: `apps/api/internal/usecase/fakes_test.go` (`memoryDevices`, `memoryNotices`, `fakeSender`, `world.notifier()`), `apps/api/internal/usecase/budget_test.go`

**Interfaces:**
- Consumes: `PushDeviceStore`, `NoticeStore`, `PushSender`, `NoticeWriter`, `PlantStore`, `SessionStore.DeleteAll`.
- Produces:

```go
type NotifierDeps struct {
	Plants   PlantStore
	Sessions SessionStore
	Devices  PushDeviceStore
	Notices  NoticeStore
	Sender   PushSender
	Writer   *NoticeWriter
	Clock    Clock
	Logger   *slog.Logger
}

func NewNotifier(d NotifierDeps) *Notifier

// Run sends what should have gone out by now and did not. It is meant to run every minute, one at a time.
func (n *Notifier) Run(ctx context.Context) error
```

- [ ] **Step 1: Testes que falham.** `runUntil(from, to)` chama `Run` a cada minuto e avança o relógio falso.
  - `TestDailyNoticeGoesOutOnce`: de 19:58 a 23:59, um envio, às 20:00.
  - `TestDailyNoticeAfterARestart`: primeira execução às 20:05 → envia. Primeira execução às 9:00 do dia seguinte → nada.
  - `TestMonthlyNoticeGoesOutOnce`: de 6:58 a 23:59 do dia 1, o do mês às 7:00 e o do dia às 20:00. No dia 2, nenhum do mês.
  - `TestOutageEndsAtHalfPastNine`: Solarman fora desde as 19:00 → um envio, às 21:30, com `Sem a produção de hoje`, e no máximo 18 chamadas a partir das 20:00.
  - `TestQuotaThatComesBackAtNine`: `ErrQuotaExhausted` até 20:59 → o número sai entre 21:00 e 21:15.
  - `TestExpoDownKeepsTheNotice`: `Send` falha até 20:09 → um envio às 20:10. Só a execução das 20:00 chama a Solarman.
  - `TestMidnightDropsTheNotice`: `Send` falha das 20:00 até 00:05 → nada chega depois da meia-noite.
  - `TestWithoutPhonesNothingIsRead`: das 20:00 à meia-noite, nenhuma chamada e nenhum registro. Um celular que se registra às 22:00 recebe o aviso do dia.
  - `TestEndedSessionIsToldOnce`: sessão apagada às 15:00 → às 20:00, só `Entre de novo no Zênite`, sem chamar a Solarman; o celular sai da lista; no outro dia, nada. Se `Send` falhar, o celular continua na lista e a rotina tenta no minuto seguinte.
  - `TestLoginBeforeMidnightStillGetsTheDay`: a sessão acaba antes das 20:00 e a pessoa entra às 21:40 → recebe o aviso do dia, com o número.
  - `TestRefusedTokenEndsTheSessions`: `ErrSessionExpired` da Solarman → `DeleteAll`, e o aviso de acesso sai em até um minuto.
  - `TestUnregisteredPhoneIsRemoved`: no envio e no recibo. Outro `Problem` vai para o log com o código e sem o token.
  - `TestReceiptsAreAskedAfterFifteenMinutes`: nada antes; depois, uma vez por minuto só enquanto houver pendentes; os de mais de 24 horas são esquecidos.
  - `TestNoticesFitTheBudget` em `budget_test.go`: a simulação de `TestDailyBudget` a 5 minutos, com um celular e `Run` a cada minuto, dá no máximo 500 chamadas.

- [ ] **Step 2: Rodar.** `go test ./internal/usecase -run 'Notice|Phone|Session|Receipts|Outage|Quota|Expo|Midnight|Token'`. Esperado: não compila.

- [ ] **Step 3: Implementar.** A cada execução: recibos pendentes; das 20h em diante, os celulares sem sessão; depois o do mês e o do dia, cada um com o próprio erro, juntos com `errors.Join`. Na memória ficam só o aviso pronto e ainda não aceito e a hora da próxima tentativa (5 minutos), por tipo e período. A partir do limite, essa espera não vale. Registrar em `notices` só depois que `Send` aceitar. O fuso vem de `PlantStore`, para funcionar sem acesso à Solarman; sem usina guardada, não faz nada.

- [ ] **Step 4: Rodar** o pacote com `-race`. Esperado: PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(api): send each notice once, and tell the phones that lost access"`

---

### Task 7: Registrar o celular pela API

**Files:**
- Modify: `packages/api-contract/openapi.yaml`, `apps/api/internal/usecase/sessions.go`, `apps/api/internal/adapter/httpapi/{handlers.go,router.go,fakes_test.go,contract_test.go,problem_test.go}`, `apps/api/cmd/api/serve.go`, `packages/core/src/testing/fake-api.ts`, `packages/core/src/index.ts`, código gerado
- Create: `packages/core/src/repositories/push-device-repository.ts`
- Test: `apps/api/internal/usecase/login_test.go` (onde estão os testes de `Sessions`), `packages/core/src/repositories/repositories.test.ts`

**Interfaces:**
- Produces: `PUT /v1/sessions/current/push-device`, `operationId: registerPushDevice`, corpo `RegisterPushDeviceRequest { pushToken: string }` com `pattern: ^Expo(nent)?PushToken\[[^\[\]]+\]$` e `maxLength: 200`, resposta 204.
- Produces, em Go: `NewSessions(s SessionStore, a AccountStore, d PushDeviceStore, clock Clock) *Sessions` e `func (u *Sessions) RegisterPushDevice(ctx context.Context, token, pushToken string) error`, também em `SessionService`.
- Produces, em `core`: `export async function savePushDevice(pushToken: string): Promise<void>`, exportada em `index.ts`. `installFakeApi` ganha a operação `registerPushDevice`, com 204.

- [ ] **Step 1: Contrato.** Acrescentar a rota e rodar `pnpm generate` na raiz.

- [ ] **Step 2: Testes que falham.**
  - `TestLogoutForgetsThePhone`: depois de `Logout`, o celular da sessão sai da lista e o de outra sessão fica. `RevokeAll` não apaga celulares.
  - `TestContract`: um caso novo, 204. `TestRequestsOutsideTheContract`: `{"pushToken":"abc"}` e corpo vazio dão 400 `invalid_request`. Sem sessão, 401.
  - `repositories.test.ts`: `savePushDevice("ExponentPushToken[a]")` manda `{ pushToken: "ExponentPushToken[a]" }`; um 404, de um servidor antigo, vira `AppError`.

- [ ] **Step 3: Rodar.** `go test ./internal/usecase ./internal/adapter/httpapi` e `pnpm --filter @zenite/core test`. Esperado: falham.

- [ ] **Step 4: Implementar.** `Logout` apaga o celular antes da sessão. `savePushDevice` usa `sendRequest`, como `closeSession`.

- [ ] **Step 5: Rodar** `pnpm lint && pnpm typecheck && pnpm test` na raiz. Esperado: PASS.

- [ ] **Step 6: Commit.** `git commit -m "feat: register the phone of a session"`

---

### Task 8: Ligar a rotina na API

**Files:**
- Create: `apps/api/cmd/api/notices.go`, `apps/api/cmd/api/notices_test.go`
- Modify: `apps/api/cmd/api/serve.go`, `apps/api/cmd/api/serve_test.go`

**Interfaces:**
- Consumes: Tasks 3 a 7.
- Produces:

```go
type application struct {
	handler  http.Handler
	notifier *usecase.Notifier
}

// newApplication replaces newHandler. The routes and the notices share the readers, and so the waits after a failure.
func newApplication(cfg config.Config, pool *pgxpool.Pool, clock usecase.Clock, push usecase.PushSender, logger *slog.Logger) (application, error)

// repeat runs the pass now and then at each interval, until ctx ends. A pass that began is allowed to finish.
func repeat(ctx context.Context, every time.Duration, pass func(context.Context) error, logger *slog.Logger)
```

- [ ] **Step 1: Testes que falham.**
  - `TestRepeat` com `testing/synctest`: roda na hora e a cada minuto; um erro e um `panic` vão para o log e a próxima execução acontece; cancelar `ctx` no meio de uma execução não cancela o contexto dela, e `repeat` só volta quando ela termina.
  - `TestNoticeReachesThePhone`, com PostgreSQL real, `fakeSolarman` e um `httptest.Server` no lugar do Expo: login, `PUT` do token, relógio em 29/12 às 20:00, `notifier.Run`. O Expo recebe `Hoje, até 10:58: 7,7 kWh`, porque a Solarman falsa parou às 10:58. Outra execução não envia de novo. O token não está no log.
  - `TestServeListensUntilInterrupted` continua passando.

- [ ] **Step 2: Rodar.** `go test ./cmd/api`. Esperado: não compila.

- [ ] **Step 3: Implementar.** `runServe` inicia `repeat` com um minuto em uma goroutine e, ao parar, cancela o contexto e espera por ela no máximo `shutdownTimeout`, também quando `listen` falha. Cada execução tem limite de 2 minutos. O cliente real usa `expo.BaseURL`.

- [ ] **Step 4: Rodar** `go test -race ./...` e `pnpm lint`. Esperado: PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(api): look for pending notices every minute"`

---

### Task 9: O app pede a permissão e se registra

**Files:**
- Create: `apps/mobile/src/notices/{push-registration.ts,push-registration.android.ts,use-push-registration.ts,push-registration.test.tsx}`, `apps/mobile/__mocks__/expo-notifications.ts`, `apps/mobile/assets/notification-icon.png`, `apps/mobile/scripts/check-google-services.js`, `apps/mobile/scripts/check-google-services.test.js`
- Modify: `apps/mobile/{package.json,app.config.ts}`, `pnpm-lock.yaml`, `.gitignore`, `apps/mobile/src/app/_layout.tsx`, `apps/mobile/src/navigation/root-navigator.tsx`, `packages/core/src/session/{session-controller.ts,session-provider.tsx,session-provider.test.tsx}`

**Interfaces:**
- Consumes: `savePushDevice`.
- Produces: `registerPhone(): Promise<void>` e `forgetPhone(): Promise<void>` nos dois `push-registration`, que nunca rejeitam; `usePushRegistration(): void`; `SessionOptions.onSignOut?: () => Promise<void>`.

- [ ] **Step 1: Instalar.** `npx expo install expo-notifications`; conferir `~58.1.12` e que só o `package.json` do celular e o lockfile mudaram.

- [ ] **Step 2: Configurar** `app.config.ts`:

```ts
android: { /* ... */ googleServicesFile: "./google-services.json" },
extra: { eas: { projectId: EXPO_PROJECT_ID } },
// plugins: the iOS entitlement needs a paid account, and iOS gets no notices
["expo-notifications", { icon: "./assets/notification-icon.png", color: "#F08A1C", defaultChannel: "daily", enableRemoteNotifications: false }],
```

  `EXPO_PROJECT_ID` é uma constante do arquivo. O valor vem de quem é dono (Task 12); até lá, `undefined`, e o registro falha em silêncio.

- [ ] **Step 3: Ícone.** Com Pillow: os pixels laranja de `adaptive-icon.png` viram brancos, o resto fica transparente, e o símbolo ocupa 80 dos 96 pixels. Olhar o resultado sobre fundo escuro.

- [ ] **Step 4: Testes que falham.** O mock guarda a permissão, os canais e os ouvintes, e começa em `denied`, para os testes que já existem não mudarem.
  - Permissão `undetermined` e aceita: os três canais são criados antes do pedido, e a API recebe `{ pushToken: "ExponentPushToken[test]" }`.
  - `denied`: não pede de novo e não registra. `granted`: registra sem pedir.
  - Sem sessão: não cria canal nem pede. Depois do login: pede.
  - `addPushTokenListener` com um token novo: registra de novo.
  - 500 e 404 da API, e `getExpoPushTokenAsync` que falha: a tela não muda e nada aparece.
  - Sair: chama `unregisterForNotificationsAsync`, mesmo com a API `pending`, e o login aparece em até 5 segundos. Sessão encerrada por 401: não chama.
  - `session-provider.test.tsx`: `onSignOut` roda só em `signOut`, e uma falha dele não impede a saída.
  - `check-google-services.test.js`: arquivo ausente, JSON inválido e sem o pacote da variante dão uma mensagem que cita `docs/apps/notices-setup.md`; com o pacote, nenhuma.

- [ ] **Step 5: Rodar.** `pnpm --filter @zenite/mobile test` e `pnpm --filter @zenite/core test`. Esperado: falham.

- [ ] **Step 6: Implementar.**
  - Canais, com importância `DEFAULT`: `daily` "Produção do dia", `monthly` "Resumo do mês", `access` "Acesso ao Zênite".
  - Pedir a permissão só com o status `undetermined`.
  - Com o app aberto: `shouldShowBanner`, `shouldShowList` e `shouldPlaySound` verdadeiros, `shouldSetBadge` falso.
  - `usePushRegistration` fica em `RootNavigator` e age quando o status vira `signed_in`.
  - Os scripts `android:dev` e `android:release` rodam `check-google-services.js` antes do `prebuild`.
  - `.gitignore`: `google-services.json` e `*-firebase-adminsdk-*.json`.

- [ ] **Step 7: Rodar** `pnpm lint && pnpm typecheck && pnpm test` na raiz, sem `google-services.json` na pasta. Esperado: PASS.

- [ ] **Step 8: Commit.** `git commit -m "feat(mobile): ask for permission and register the phone"`

---

### Task 10: Tocar abre o período do aviso

**Files:**
- Create: `apps/mobile/src/notices/use-notice-tap.ts`, `apps/mobile/src/notices/notice-tap.test.tsx`, `apps/mobile/src/navigation/use-history-selection.ts`
- Modify: `apps/mobile/src/navigation/root-navigator.tsx`, `apps/mobile/src/screens/history-screen.tsx`

**Interfaces:**
- Consumes: `data` da Task 4 (`{ period, date }`); `parseSelection`, `currentSelection`, `usePeriodNavigation`, `usePlantToday`.
- Produces: `useNoticeTap(): void`; `useHistorySelection(today: string): PeriodNavigation`; parâmetros `period`, `date` e `notice` em `/history`.

- [ ] **Step 1: Testes que falham,** com `openApp`:
  - App fechado (`getLastNotificationResponse` devolve o aviso do dia 28/12/2026): abre `/history` com "28 de dezembro de 2026" e "Dia" escolhido. Aviso de 11/2026: "Novembro de 2026".
  - App aberto em `/inverter`, pelo ouvinte: o mesmo.
  - Histórico aberto em outro período: muda para o do aviso. Seta apertada 100 ms antes: passado um segundo, continua no do aviso, e a última leitura é a dele.
  - Depois do aviso, "Mês" e as setas funcionam. Um segundo aviso, do mesmo período, volta para ele. Pela barra, Início e Histórico não reabrem o aviso.
  - Aviso sem `data`, com `period: "week"` ou com data futura: os dois últimos abrem o mês atual; o sem `data` não navega.
  - Sem sessão: fica no login e, depois de entrar, o app abre no Início.
  - Os testes antigos do Histórico continuam iguais.

- [ ] **Step 2: Rodar.** Esperado: falham.

- [ ] **Step 3: Implementar.** `useNoticeTap` lê `getLastNotificationResponse()` e assina `addNotificationResponseReceivedListener` quando há sessão, navega com `router.navigate` e chama `clearLastNotificationResponse()`. Sem sessão, só limpa. O parâmetro `notice` é o identificador do aviso: `useHistorySelection` guarda o período em memória, como hoje, e só obedece ao endereço quando esse identificador muda, por meio de `navigation.select`, que também para as setas.

- [ ] **Step 4: Rodar** `pnpm lint && pnpm typecheck && pnpm --filter @zenite/mobile test`. Esperado: PASS.

- [ ] **Step 5: Commit.** `git commit -m "feat(mobile): open the period of a notice"`

---

### Task 11: Documentação

**Files:**
- Create: `docs/api/notices.md`, `docs/apps/notices-setup.md`, `docs/architecture/decisions/0010-pending-notices-in-postgresql.md`, `docs/architecture/decisions/0011-expo-push-with-texts-from-the-api.md`
- Modify: `docs/out-of-scope.md`, `docs/README.md`, `README.md`, `docs/api/{README,database,authentication}.md`, `docs/apps/{README,builds,navigation,state-and-session}.md`, `docs/architecture/{overview,api-layers,quota-and-cache}.md`, `docs/architecture/decisions/README.md`, `docs/development/{environment,testing}.md`, `docs/deployment/operations.md`

- [ ] **Step 1: `docs/api/notices.md`.** Horários e limites, o que cada falha produz, sessão terminada, recibos, e como ver o que saiu (`SELECT kind, period, title, sent_at FROM notices ORDER BY sent_at DESC LIMIT 10`) no computador e no servidor.
- [ ] **Step 2: `docs/apps/notices-setup.md`.** Passo a passo de quem é dono, conferido na documentação atual do Expo pelo Context7: projeto no Expo e `projectId`; projeto no Firebase com `dev.psilva1982.zenite` e `dev.psilva1982.zenite.dev`; `google-services.json` em `apps/mobile`; chave da conta de serviço enviada em expo.dev, **Credentials**, para os dois identificadores; reinstalar pelo cabo. Uma tabela de problemas: `MismatchSenderId`, `InvalidCredentials`, permissão recusada, aviso atrasado.
- [ ] **Step 3: ADRs** no formato dos existentes. O 0010 explica por que não cron nem Redis. O 0011, por que a API escreve textos em português.
- [ ] **Step 4: Os demais.** `out-of-scope.md`: sai "Push notifications"; entram avisos no iOS e o token de acesso do Expo. `environment.md`: `google-services.json` e o `projectId`. `quota-and-cache.md`: `AskDays` e o custo dos avisos.
- [ ] **Step 5: Conferir** os links relativos e `wc -l` de no máximo 80 em cada arquivo mudado. Os que já passavam do limite não crescem.
- [ ] **Step 6: Commit.** `git commit -m "docs: explain the production notices"`

---

### Task 12: Conferir no aparelho

Precisa de quem é dono. Nada aqui é dado como feito sem ter acontecido.

- [ ] **Step 1: Pedir a quem é dono** os passos de `docs/apps/notices-setup.md`. Colocar o `projectId` em `app.config.ts` e fazer o commit: `git commit -m "chore(mobile): set the Expo project"`. Conferir com `git status --ignored` que `google-services.json` está ignorado.
- [ ] **Step 2: Emulador com Google Play.** `pnpm android:dev`, login na API de casa, aceitar a permissão. Em `push_devices` há uma linha.
- [ ] **Step 3: Receber.** Com o app fechado, enviar pela ferramenta de testes do Expo (expo.dev/notifications) uma mensagem igual à da Task 4. Conferir o ícone, o texto com acentos, o tipo em Configurações e o toque, com o app fechado e aberto. O token não vai para nenhum arquivo.
- [ ] **Step 4: O aviso de verdade.** Deixar a API de casa ligada até as 20h. O número é o do Histórico, há uma linha em `notices`, e 15 minutos depois `push_tickets` está vazia, sem erro no log.
- [ ] **Step 5: Conferência final.** `pnpm lint && pnpm typecheck && pnpm test && pnpm build` na raiz.
- [ ] **Step 6: Entregar.** Dizer o que foi conferido e o que não foi: o aviso pelo servidor de produção depende do merge na `main` e de instalar o "Zênite" pelo cabo, e o resumo do mês, do primeiro dia 1.
