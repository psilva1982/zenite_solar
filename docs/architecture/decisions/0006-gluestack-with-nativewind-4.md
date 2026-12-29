# 0006: gluestack 5 with NativeWind 4

Accepted on 2026-12-29.

## Context

gluestack-ui 5 delivers its components as source code, styled with NativeWind or UniWind. The components must
work in two Expo apps, from a package of a pnpm monorepo, with Expo SDK 58.

## Decision

Use NativeWind 4 with Tailwind 3.4. Copy to `packages/ui/src/gluestack` only the components in use, reduced to the
variants of the design. A button of the package was tested first on the web and on Android, in development and in
production.

## Alternatives

- **NativeWind 5 with Tailwind 4:** newer, but its documentation says that the web does not work yet in monorepos.
- **UniWind:** the way out if NativeWind had failed. It did not.
- **All the components of gluestack:** most would never be used.

## Consequences

- The command line of gluestack does not work here. New components are copied by hand.
- Fixes in gluestack arrive only when someone copies them.
- Tailwind stays in version 3 until NativeWind changes.
- NativeWind changes the JSX of the files that use classes. `packages/core` declares the one of React.
