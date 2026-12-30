# Blocks and theme

`packages/ui` has what both apps show. It is written with React Native components and NativeWind classes, and
runs in the browser through React Native Web.

| Directory | Content |
|---|---|
| `src/theme` | Colors, letters and the focus ring |
| `src/gluestack` | Button and text field of gluestack |
| `src/blocks` | Cards, lists, menus, fields and notices of the design |
| `src/charts` | Curve of a day and bars of a period, drawn with `react-native-svg` and views |
| `src/motion` | The pieces that move. The other directories do not import Reanimated. See [Motion](motion.md) |
| `src/testing` | Helpers for the tests of what moves |

## Theme

`src/theme/tokens.js` has the colors of the design. The Tailwind preset (`tailwind-preset.js`) gives them to the
classes, and the SVG elements read them directly. Do not write a color in a component.

- Outfit comes inside the app, with one family per weight: use `font-medium`, never a `fontWeight`.
- Sizes are in pixels, as in the design. `inlineRem: 16` in the Metro configuration of the mobile app makes
  one `rem` have 16 px there too. NativeWind uses 14 by default, and the buttons became too small.
- Blocks with two sizes take `size="phone"` or `size="panel"`.

## gluestack

The two components were copied from gluestack-ui (branch `main-v4-alpha`, commit `6572e87`), as its command line
does, and reduced to the variants of the design. The command itself does not work with pnpm in this monorepo.
To add another component, copy it to `src/gluestack` in the same way. See
[ADR 0006](../architecture/decisions/0006-gluestack-with-nativewind-4.md).

## Accessibility

- What can be pressed has at least 44 px. The exception is the bars of a chart, which are as wide as they fit:
  the arrows reach the same periods, and on the web so does the table.
- Every chart has a description, and every bar says its period and value.
- Letters grow with the setting of the device up to 200 %. The period buttons stop at 150 % and the axes of the
  charts at 110 %, because they do not fit otherwise.
- On the web everything works with the keyboard, with a visible focus.

## Platform differences

They are few and stay inside the block that needs them, with classes such as `web:hover:` or with
`followLink`, which leaves special clicks to the browser. Screens do not check the platform.

The picture of the roof (`src/assets/roof.jpg`) is the one of the design. This repository is public, so a
picture of the real house would be public too.
