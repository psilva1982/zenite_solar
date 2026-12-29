# 0001: A server holds the Solarman credentials

Accepted on 2026-12-29.

## Context

The first idea was to keep the App ID and the App Secret in the apps and call Solarman from them. But:

- Solarman answers 405 to the CORS preflight, so browsers cannot call it. This was tested on 2026-12-29.
- Whatever is in an app bundle can be extracted.
- With two apps, each one would spend the call quota without knowing about the other.

## Decision

A Go API with chi holds the credentials, calls Solarman and stores the data. It has its own sessions: the
mobile app keeps an opaque token in `expo-secure-store`, and the web app uses an `HttpOnly` cookie.

## Alternatives

- **Proxy that only adds the credentials:** solves CORS, but not the quota nor the history.
- **Storage in the apps (Dexie, AsyncStorage):** duplicates data that the server already has, and the
  credentials would still be exposed.

## Consequences

- There is a server to run and to keep available.
- Without the server, the apps show a notice instead of the last numbers.
- The web app and the API must be on the same site, because of the cookie.
