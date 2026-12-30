/** Everything that says how things move in both apps. No screen, block or chart writes a number of these. */

/** They settle in 0.4, 0.6 and 0.75 seconds, going a little too far before coming back. */
export const springs = {
  touch: { mass: 1, stiffness: 1100, damping: 33 },
  standard: { mass: 1, stiffness: 500, damping: 22.4 },
  slow: { mass: 1, stiffness: 360, damping: 19 },
} as const;

interface Spring {
  mass: number;
  stiffness: number;
  damping: number;
}

/** The same spring, firmer if in a way of this length it would go past the end by more than `most`. */
export function springFor(spring: Spring, distance: number, most: number): Spring {
  if (distance === 0) return spring;
  const swing = Math.log(Math.min(most / Math.abs(distance), 1));
  const ratio = -swing / Math.hypot(Math.PI, swing);
  return { ...spring, damping: Math.max(spring.damping, 2 * ratio * Math.sqrt(spring.stiffness * spring.mass)) };
}

/** What does not swing, in milliseconds. */
export const durations = { fade: 180, close: 260, curve: 1000, pulse: 1600, breathe: 1200 } as const;

/** How far from its place each thing starts, in pixels. */
export const distances = { page: 36, opening: 46, swap: 34, message: 8 } as const;

export const scales = { pressed: 0.9, pressedWide: 0.97, opening: 0.88, pulse: 3 } as const;

/** The most transparent point of what is pressed, of what pulses, at the start, and of what breathes, halfway. */
export const fades = { pressed: 0.8, pulse: 0.5, breathe: 0.5 } as const;

/** The mark of the chosen option goes past its place by no more than this part of its own size. */
export const MARKER_SWING = 0.2;

/** A bar goes past its size by no more than this part of the chart, for it not to reach the text over it. */
export const EXTENT_SWING = 0.08;

/** Time between one item of a sequence and the next, in milliseconds. */
export const staggers = { page: 35, opening: 90, fewBars: 40, manyBars: 12, longest: 450 } as const;

/** When an item of a sequence starts to move. */
export function delayOf(order: number, step: number): number {
  return Math.min(order * step, staggers.longest);
}
