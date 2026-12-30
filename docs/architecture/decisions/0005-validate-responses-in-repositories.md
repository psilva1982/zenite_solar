# 0005: The apps check the answers of the API

Accepted on 2026-12-29.

## Context

Orval generates the calls and the Zod schemas, but the calls trust what arrives. An installed app can be older
than the API, and a wrong field would show up as a broken screen or as a wrong number.

## Decision

The repositories of `packages/core` check every answer with the generated schema. If it does not match, the person
reads that the app and the server do not combine. The hooks of `core` use the generated ones, replacing only the
function that calls the API.

## Alternatives

- **Trust the types:** less code, but TypeScript checks nothing at run time.
- **Check inside the axios instance:** a single place, but it does not know which schema belongs to each route
  without a hand-written map.

## Consequences

- A repository is one line per operation, with the call and the schema.
- The error never carries the request, which may have the password.
- A field that the API stops sending breaks the older apps on purpose. A new field does not.
