# Motion

Everything that moves in the two apps is made of the pieces of `packages/ui/src/motion`, with one spring. They use
Reanimated, and ESLint refuses to import it anywhere else, except in the helpers of the tests. See
[ADR 0007](../architecture/decisions/0007-own-motion-pieces-with-reanimated.md).

## Values

They are all in `motion-values.ts`. A screen, a block or a chart never writes a time, a distance or a spring.

| Spring | Stiffness | Damping | Settles in | Used by |
|---|---|---|---|---|
| `touch` | 1100 | 33 | 0.4 s | What is pressed |
| `standard` | 500 | 22.4 | 0.6 s | Marker, tabs, texts, notices, pages of the web |
| `slow` | 360 | 19 | 0.75 s | Cards of the phone when they open, bars |

- Colors, opacity (0.18 s), the notice that closes (0.26 s) and the curve of the day (1 s) do not swing.
- `springFor` makes the spring firmer where a long way would swing too far: the marker passes its place by 20 % of
  its size at most, and a bar by 8 % of the height of the chart.
- Items of a sequence start 35 ms apart on a page of the web and 90 ms apart on the phone, and the last one 0.45 s
  after the first at most.

## Pieces

| Piece | What it does |
|---|---|
| `Touch` | Shrinks and fades while pressed. The area that answers keeps its size |
| `useMarker`, `Marker`, `MarkedText`, `MarkedSwap` | Mark that goes to the chosen option, with the colors of the label following it |
| `Swap` | Text that changes: from the side of the chosen period, or from below in a new reading |
| `Appear` | Comes into place once, when it shows up |
| `EntranceGroup`, `Entrance` | Title and cards that come in with their screen, in sequence |
| `Collapsible` | Opens and closes the room of a notice |
| `Extent` | Bar whose size goes from the old number to the new one |
| `Reveal` | Uncovers the curve from left to right |
| `HoldSize` | Keeps the height of the content before while the next one is on its way |
| `Loop` | Pulse of the state dot and breath of the waiting cards |

The tabs of the phone slide with the transition of Expo Router, which uses the `Animated` of React Native:
`tab-transition.ts` gives it the `standard` spring. The background is one for the four tabs, and stays still.

## When something enters

| | Enters | Does not enter |
|---|---|---|
| Phone | Once for each screen while the app is open, when its data arrives | A tab already seen, a new reading |
| Web | At each change of page, from below or from above as in the menu | Another period of the history, a new reading |

Waiting cards never enter. A card that comes back after a failure takes its place without moving.
The name given to `Entrance` is what the group remembers, so it must not change with the data.

## Rules

- The new text is on the screen, and available to screen readers, at once. Only its look moves.
- What moves can be pressed, and a change of mind starts from where things are.
- What leaves cannot be pressed, focused or read.
- With "reduce motion" on, nothing changes place, grows or pulses, and only colors fade. `useIsStill` tells it, and
  every piece obeys. Reanimated reads the setting when the app opens.

## Measured

Late frames in a production build, on the Android emulator, with `dumpsys gfxinfo` (limit of the design: 5 %):
1.5 % in 20 changes of tab, 1.2 % in 20 changes of month. It was not measured on a phone.
On the web, a page at rest with the dot pulsing takes 0.7 ms of script in 10 s.

## To add a movement

1. Use a piece that exists. Most changes are a number or a text that one of them already takes.
2. If none fits, create one in `src/motion`, with its values in `motion-values.ts` and the case of `useIsStill`.
3. Test it with the [clock of the tests](../development/testing.md#motion), and look at it on Android and in the
   browser.

Animated components come from `animated.ts`, where `withClasses` keeps the class and the animated style apart: the
class goes in `classStyle`. NativeWind would join them in one object, and on Android Reanimated drops everything in
that object except its own values.

Keep the `role` of a card constant, as `Card` does. When it changes, React Native Web replaces the element and
mounts again everything inside it, and what was moving starts from zero.
