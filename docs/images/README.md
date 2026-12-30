# Images

Pictures of the real screens, used in the [README of the project](../../README.md).

| File | Screen |
|---|---|
| `web-overview.png` | Overview of the web panel |
| `web-history.png` | History of a month in the web panel |
| `mobile-home.png` | Início, on Android |
| `mobile-history.png` | Histórico, on Android |
| `mobile-inverter.png` | Inversor, on Android |

**The numbers are not from the house.** This repository is public, so the pictures use the example data of the
tests, in `packages/core/src/testing/fixtures.ts`. Never replace them with pictures of the real plant: the screens
show the e-mail of the account, the serial number of the inverter and how much the house generates.

## Taking them again

Do it when a screen changes. There is no script for this in the repository.

1. Run a small local server that answers the routes of `/v1` with the `build*` functions of the fixtures and with
   `Cache-Control: no-store`. The alerts answer `available: false`, as in the real installation.
2. Start each app on a port of its own, with `EXPO_PUBLIC_API_URL` in the terminal pointing to that server. Check
   that every request goes to it: the bundle also carries the address of `.env.development.local`.
3. Set the clock to 2026-12-29 13:53, the moment of the fixtures. Otherwise the screens say that the data is old.
4. Web: 1440 px wide, scale 1.25, tall enough for the whole page, without scroll bars.
5. Android: an emulator with 720x1600 and density 280, and an APK built for x86_64. The one of the phone does not
   open there.
6. Keep each file under 500 KB, and look at it before committing.
