# Out of scope

Remove an item when it is delivered.

## Next stage: publication

- A VPS on the internet, with a domain, HTTPS and the web app on the same domain as the API. Development
  keeps using the API of the computer, through its address in the local network.
- Backup of the database, a login limit for each client behind the proxy, and the signing and delivery of
  the Android app.

## Waiting for something else

- Building and testing on iOS needs a Mac, and a paid Apple Developer account for a real iPhone.
- A picture of the real house. The one of the design is in its place, and this repository is public.
- Previous months of alerts, and alert names in Portuguese, need Solarman to enable the alert list.

## Showcase

- A moving picture of the [motion](apps/motion.md) in the README.
- A license, and the description of the repository on GitHub.

## Parts of the design left out

- The dark sky of the Início screen at night. At night only the texts and the state change.

## Not planned

- Push notifications.
- More than one plant or account.
- Changing anything at Solarman. The API only reads.
- Vibration on touch, which needs another library, and gestures such as dragging to change the tab or the month.
- Dark theme, languages other than Portuguese, and use without the server.
- Numbers of a point of the charts under the mouse. Each bar has its value for screen readers, and the tables
  and summaries show the numbers.

## Known limits

- In a chart, a reading with more than 30 minutes of silence before and after it has no line of its own.
- In the web panel at the width of a phone, some titles of the tables break in the middle of the word, and one
  caption of the history may be cut. On the phone, use the app.
- Leaving with the server down gives no sign of progress, for up to 5 seconds on the phone.
- After the login, the web panel opens the Overview, not the address that asked for the login.
- The first login chooses the plant and its inverter. Changing `SOLARMAN_STATION_ID` or replacing the
  inverter requires a [manual step](api/database.md#changing-the-plant-or-the-inverter).
- The alert fields and the offline state of the collector follow the Solarman documentation and have not
  been checked against real responses. See [what is unconfirmed](architecture/solarman.md#unconfirmed).
