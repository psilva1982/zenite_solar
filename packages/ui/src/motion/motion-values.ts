/** Everything that says how things move in both apps. No screen, block or chart writes a number of these. */

/** They settle in 0.4, 0.6 and 0.75 seconds, going a little too far before coming back. */
export const springs = {
  touch: { mass: 1, stiffness: 1100, damping: 33 },
  standard: { mass: 1, stiffness: 500, damping: 22.4 },
  slow: { mass: 1, stiffness: 360, damping: 19 },
} as const;

/** What does not swing, in milliseconds. */
export const durations = { fade: 180, close: 260, curve: 1000, pulse: 1600, breathe: 1200 } as const;

/** How far from its place each thing starts, in pixels. */
export const distances = { page: 36, opening: 46, swap: 34, message: 8 } as const;

export const scales = { pressed: 0.9, pressedWide: 0.97, opening: 0.88 } as const;

/** Time between one item of a sequence and the next, in milliseconds. */
export const staggers = { page: 35, opening: 90, fewBars: 40, manyBars: 12, longest: 450 } as const;

/** When an item of a sequence starts to move. */
export function delayOf(order: number, step: number): number {
  return Math.min(order * step, staggers.longest);
}
