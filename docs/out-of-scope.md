# Out of scope

Remove an item when it is delivered.

## Next stage

- Signing the Android app with a key of its own, and delivering it without the cable. For now it is
  [installed by hand](apps/builds.md#install-on-the-phone).
- Backup of the database. The readings come again from Solarman: only the tariff and the refresh interval would be
  lost.
- Running `actionlint` and `shellcheck` in GitHub Actions.
- Demanding the access token of Expo ("Enhanced security") to send notices. For now, whoever finds the push token of a
  phone can send notices to it.

## Waiting for something else

- Building and testing on iOS needs a Mac, and a paid Apple Developer account for a real iPhone.
- Notices on iOS need the same. The app does nothing about them there.
- A picture of the real house. The one of the design is in its place, and this repository is public.
- Previous months of alerts, and alert names in Portuguese, need Solarman to enable the alert list.

## Showcase

- A moving picture of the [motion](apps/motion.md) in the README.
- A license, and the description of the repository on GitHub.

## Parts of the design left out

- The dark sky of the Início screen at night. At night only the texts and the state change.

## Not planned

- Notices about alerts, goals, savings or the year, choosing their times, and a panel with the ones that went out.
- More than one plant or account.
- Changing anything at Solarman. The API only reads.
- Vibration on touch, which needs another library, and gestures such as dragging to change the tab or the month.
- Dark theme, languages other than Portuguese, and use without the server.
- Numbers of a point of the charts under the mouse. Each bar has its value for screen readers, and the tables
  and summaries show the numbers.

## Known limits

- The general limit of requests of Traefik adds up all the visitors, because it does not trust the headers of
  Cloudflare. It belongs to [traefik-router](https://github.com/psilva1982/traefik-router).
- Another container in the network of Traefik could [forge the address of a visitor](architecture/decisions/0009-trust-the-edge-for-the-visitor-address.md#consequences).
- The site is out for a few seconds in each release, and a tab that was open may need a reload.
- The API at home and the one on the server count their calls separately, but use the same quota of Solarman. Do not
  leave both with an app open all day.
- In a chart, a reading with more than 30 minutes of silence before and after it has no line of its own.
- In the web panel at the width of a phone, some titles of the tables break in the middle of the word, and one
  caption of the history may be cut. On the phone, use the app.
- Leaving with the server down gives no sign of progress, for up to 5 seconds on the phone.
- After leaving without network, the notices go on until the app is
  [opened once with network](apps/state-and-session.md#notices).
- If Firebase erases the address of the phone but its answer is lost, the next login registers an address that no longer
  works, and the notices may not arrive.
- Whoever logs in again in the seconds in which "Entre de novo no Zênite" goes out gets no notices until the next opening
  of the app.
- After the login, the web panel opens the Overview, not the address that asked for the login.
- The first login chooses the plant and its inverter. Changing `SOLARMAN_STATION_ID` or replacing the
  inverter requires a [manual step](api/database.md#changing-the-plant-or-the-inverter).
- The alert fields and the offline state of the collector follow the Solarman documentation and have not
  been checked against real responses. See [what is unconfirmed](architecture/solarman.md#unconfirmed).
