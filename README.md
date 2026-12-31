<p align="center">
  <img src="packages/ui/assets/logo.svg" width="96" alt="Zênite logo, an orange sun rising inside a dark circle">
</p>

# ☀️ Zênite

**The sun clocks in at 6 a.m. Zênite keeps the timesheet.**

A solar generation monitor for one house: a web panel, an Android app and a Go API, all in one monorepo.

<img src="docs/images/web-overview.png" width="100%" alt="Overview of the web panel: power now, energy today and this month, estimated savings, a bar for each month and the curve of the day">

## 👀 Take a look

The same roof, in your pocket:

<p align="center">
  <img src="docs/images/mobile-home.png" width="30%" alt="Home screen of the app, with the power now and the curve of the day">
  <img src="docs/images/mobile-history.png" width="30%" alt="History screen of the app, with a bar for each day of December">
  <img src="docs/images/mobile-inverter.png" width="30%" alt="Inverter screen of the app, with the two strings and the output to the grid">
</p>

And for those who like to look back at every sunny day (and hold a grudge against the cloudy ones):

<img src="docs/images/web-history.png" width="100%" alt="History of the web panel: energy per day in December, a summary of the month and a table of the last days">

The screens are real, the numbers are [example data](docs/images/README.md). The interface speaks Brazilian Portuguese. 🇧🇷

## 🤔 Why it exists

The inverter already reports to Solarman, and Solarman already has an app. It also has more buttons than a cockpit,
and most days there is a single question: "how much did the roof make today?". Zênite reads the same data and answers
that on the first screen. At 8 p.m., the Android app says it without being asked.

## 🧠 The fun parts

- **Solarman counts every call. So does Zênite.** With an app open all day, reading every 5 minutes, it plans for
  [494 calls at most](docs/architecture/quota-and-cache.md). Nobody looking? Only the notices ask.
- **The secrets stay with the grown-ups.** Only the API holds the Solarman credentials. The apps
  [never call Solarman](docs/architecture/decisions/0001-server-holds-solarman-credentials.md), so there is nothing to dig out of them.
- **Go and TypeScript read from the same script.** One OpenAPI file [comes before the code](docs/architecture/decisions/0002-contract-first-api.md).
  oapi-codegen turns it into the Go server; Orval, into the client, the Zod schemas and the TanStack Query hooks.
- **"I don't know" is a valid answer.** The apps check every response against the contract, and an unknown value is
  "—". [A failure is never a zero](docs/apps/state-and-session.md#failures): 0 kWh at noon would scare anyone.
- **Everything bounces, politely.** Both apps move with [one table of springs](docs/apps/motion.md), and hold still
  when the device asks for less motion.

## 🏗️ How it fits together

```
web panel ───┐     ┌──> Solarman
             ├──> API ──> PostgreSQL
Android app ─┘     └──> Expo, for the notices of the Android app
```

| Part | Made with |
|---|---|
| Web and Android | TypeScript, Expo, Expo Router, React Native, gluestack, NativeWind, Reanimated, TanStack Query |
| API | Go, chi, PostgreSQL, sqlc, sql-migrate |
| Contract | OpenAPI, oapi-codegen, Orval, Zod |
| Monorepo | Turborepo, pnpm, Docker Compose |
| [Deploy](docs/deployment/README.md) | GitHub Actions, Docker, Traefik, Cloudflare |

There is a [longer tour](docs/architecture/overview.md), and a record of [why it is like this](docs/architecture/decisions/README.md).

## 🚀 Run it

You need a Solarman account with a plant in it, and API credentials (an App ID and an App Secret). In other words:
yes, the solar panels are mandatory. Got everything? The [setup guide](docs/development/setup.md) takes it from there.

## 🚧 Not yet

- **iOS:** the same code should run there, but it has never been built. It is waiting for a Mac.
- **A demo to click:** Zênite only lets in the owner of the roof. The pictures above are the whole tour.
- **The rest:** [what was left out, and why](docs/out-of-scope.md).

## 👋 Made by

[psilva1982](https://github.com/psilva1982), who also writes at [psilva1982.dev](https://psilva1982.dev). The curious can keep digging in the [documentation](docs/README.md).

The design is based on two Dribbble shots: [HELION Smart Solar Energy Monitoring App](https://dribbble.com/shots/27908507-HELION-Smart-Solar-Energy-Monitoring-App),
for the phone, and [HELION Solar Energy Monitoring Management Dashboard](https://dribbble.com/shots/27913019-HELION-Solar-Energy-Monitoring-Management-Dashboard),
for the web panel. The credit for the good taste goes there.
