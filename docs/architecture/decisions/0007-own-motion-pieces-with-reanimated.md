# 0007: Own motion pieces with Reanimated

Accepted on 2026-12-29.

## Context

The apps looked static. The chosen style has a spring in everything: things go a little past their place and come
back. It must be the same on the web and on the phone, and obey the "reduce motion" setting of the device.

## Decision

Small pieces in `packages/ui/src/motion`, made with the shared values and `withSpring` of Reanimated, and a single
table of values. Nothing else imports Reanimated. Two exceptions:

- **Tabs of the phone:** the transition that Expo Router offers, with the `Animated` of React Native and the same
  spring. With Reanimated, the navigation would have to be written again.
- **Movements without an end** (state dot and waiting cards): the CSS animations of Reanimated, so that the
  browser does not calculate each frame all day long.

## Alternatives

- **CSS transitions of Reanimated:** less code, but the spring would be a curve that imitates it, with a fixed time,
  and would start again at each press.
- **Ready animations (`entering`, `exiting`, `layout`) with `springify`:** the least code, but the documentation
  says that their spring does not work on the web yet.

## Consequences

- A new movement needs a piece, not only a property. In exchange, it is the same in both apps.
- NativeWind and Reanimated need the adapter `withClasses` to work on the same component.
- The tests run the real Reanimated with a fake clock, except for the CSS animations, which it turns off in Jest.
- A new version of Reanimated affects one directory.
