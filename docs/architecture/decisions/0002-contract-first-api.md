# 0002: The OpenAPI contract comes before the code

Accepted on 2026-12-29.

## Context

The API is in Go and the apps in TypeScript. Both need the same types, and Orval needs an OpenAPI file.

## Decision

`packages/api-contract/openapi.yaml` is written by hand. `oapi-codegen` generates the chi server from it,
and Orval will generate the client of the apps. Requests are validated against it at run time.

## Alternatives

- **Code first with Huma:** no YAML, but one more framework, and the handlers take its shape.
- **Annotations in comments:** little change to the code, but nothing prevents the contract from
  drifting away from it.

## Consequences

- A handler that differs from the contract does not compile.
- The contract can be reviewed before the code exists.
- The generated code is committed, and the lint fails when it is outdated.
