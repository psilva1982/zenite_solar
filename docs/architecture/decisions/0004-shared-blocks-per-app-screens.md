# 0004: The apps share blocks, and each one has its screens

Accepted on 2026-12-29.

## Context

The web and mobile apps show the same data, but the design has different screens for each: a side menu and wide
tables on the web, tabs and stacked cards on the phone.

## Decision

`packages/ui` has the blocks and `packages/core` has the rules, the texts and the data. Each app assembles its
own screens with them. The two packages do not know each other.

## Alternatives

- **Shared screens that adapt:** fewer files, but a condition per platform on almost every screen, and a change
  for the phone could break the web.
- **One app for the three platforms:** the same problem, and the request was for two apps.

## Consequences

- A number or a text changes in one place for both apps.
- The assembly of each screen is written twice, and so are a few lines that join `core` and `ui`.
- A change in a block must be looked at in both apps.
