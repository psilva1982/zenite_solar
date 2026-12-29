import { Extrapolation, interpolate, useDerivedValue, type DerivedValue } from "react-native-reanimated";

import type { MarkerState } from "./use-marker";

/** Part of an option that has to be over the marker for its colors to start to change, and to be done with it. */
const TURN = [0.25, 0.75];

/** How far the colors of an option are, from 0 (away from the marker) to 1 (over it). */
export function useCover({ current, isReady, boxes, x, y, width, height }: MarkerState, option: string): DerivedValue<number> {
  const box = boxes[option];
  const isCurrent = option === current;

  return useDerivedValue(() => {
    if (!isReady || !box || width.get() === 0) return isCurrent ? 1 : 0;
    const across = Math.min(x.get() + width.get(), box.x + box.width) - Math.max(x.get(), box.x);
    const along = Math.min(y.get() + height.get(), box.y + box.height) - Math.max(y.get(), box.y);
    const covered = (Math.max(across, 0) * Math.max(along, 0)) / (box.width * box.height || 1);
    return interpolate(covered, TURN, [0, 1], Extrapolation.CLAMP);
  });
}
