# Navigation

Both apps use Expo Router. Files in `src/app` only connect an address to a screen of `src/screens`, because
every file there becomes a route. Tests live next to the screens and in `src/navigation`.

| Screen | Web | Mobile |
|---|---|---|
| Login | `/sign-in` | `/sign-in` |
| Overview, or Início | `/` | tab `/` |
| History | `/history?period=&date=` | tab `/history` |
| Inverter | `/inverter`, with the alerts | tab `/inverter` |
| Alerts | in `/inverter` | `/alerts` |
| Settings | `/settings` | tab `/settings` |

Without a session, every address leads to the login. After the login, the first screen opens.

## Web

`src/navigation/session-gate.tsx` waits for the server to say whether there is a session. Then the layout of
`src/app/(panel)` puts the menu around the screens: on the side from 1024 px on, at the bottom below that.

Links are real links, so the browser can open them in another tab. A plain click changes the screen without
loading the page again. An unknown address leads to the Overview.

### The address of the history

| Parameter | Value |
|---|---|
| `period` | `day`, `month`, `year` or `total` |
| `date` | `2026-12-29`, `2026-12` or `2026`. Absent in `total` |

- Anything else, or a date in the future, opens the current month.
- A bar, a row of the table or the period buttons create an entry in the history of the browser, so "back"
  returns to the previous period.
- The arrows change the current entry. Otherwise "back" would go through each press.
- Another period is the same page: it goes back to the top, but is not mounted again. `src/navigation/panel-slot.tsx`
  takes care of that, and tells the page from which side of the menu it comes.
- The arrows wait half a second without a press before reading, because each day never seen costs at least
  one call of the [quota](../architecture/quota-and-cache.md).

`src/navigation/history-address.ts` does all of this.

## Mobile

`src/navigation/root-navigator.tsx` holds the splash screen until the fonts and the token are ready, and
protects the routes. The bottom bar is `BottomNav`, of `ui`, over the tabs of Expo Router. The screens slide
in the order of the bar, with the [spring](motion.md) of everything else.

The period of the history lives in memory: the tab keeps it while the app is open. Only a notice changes it from
outside. The back button of Android
goes from another tab to Início, closes the app from there, and returns to the previous screen from the alerts.

### Tapping a notice

- The notice of the day opens the history in that day, and the one of the month in that month, with the app closed or
  open in any screen. The ones that say there is no number do the same.
- The address is `/history?period=&date=&notice=`. `notice` numbers the taps, and `use-history-selection.ts` obeys the
  address only when it changes. So the arrows still work after a tap, and the same notice can be tapped again.
- What is over the tabs, such as the alerts, closes first.
- "Entre de novo no Zênite" only opens the app, which asks for the login. Without a session, so does any notice, and
  after the login Início opens.
- A notice opens its period once, even if Android recreates the app later: see [the plugin](builds.md#android).
