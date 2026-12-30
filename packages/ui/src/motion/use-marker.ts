import { useEffect, useRef, useState } from "react";
import type { LayoutChangeEvent, LayoutRectangle } from "react-native";
import { useSharedValue, withSpring, type SharedValue } from "react-native-reanimated";

import { MARKER_SWING, springFor, springs } from "./motion-values";
import { useIsStill } from "./use-is-still";

export interface MarkerState {
  current: string | null;
  /** The place of the current option is known. Until then, the option paints itself. */
  isReady: boolean;
  /** Place of each option inside the group. */
  boxes: Readonly<Record<string, LayoutRectangle>>;
  x: SharedValue<number>;
  y: SharedValue<number>;
  /** Zero while the marker has no place, or while the first one is on its way to the thread that draws. */
  width: SharedValue<number>;
  height: SharedValue<number>;
}

interface UseMarkerResult {
  marker: MarkerState;
  /** Follows the place of an option. Goes to its `onLayout`. */
  track: (option: string) => (event: LayoutChangeEvent) => void;
}

/** The mark of the chosen option. It moves when the choice changes, and jumps when only the layout does. */
export function useMarker(current: string | null): UseMarkerResult {
  const isStill = useIsStill();
  const [boxes, setBoxes] = useState<Record<string, LayoutRectangle>>({});
  const marked = useRef(current);
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  const width = useSharedValue(0);
  const height = useSharedValue(0);

  useEffect(() => {
    const previous = marked.current;
    if (previous === current) return;
    marked.current = current;
    const box = current === null ? undefined : boxes[current];
    if (!box) {
      width.set(0);
      return;
    }

    const from = previous === null || isStill ? undefined : boxes[previous];
    const to = (end: number, start: number | undefined, size: number) =>
      start === undefined ? end : withSpring(end, springFor(springs.standard, end - start, size * MARKER_SWING));
    x.set(to(box.x, from?.x, box.width));
    y.set(to(box.y, from?.y, box.height));
    width.set(to(box.width, from?.width, box.width));
    height.set(to(box.height, from?.height, box.height));
  }, [current, boxes, isStill, x, y, width, height]);

  const track = (option: string) => (event: LayoutChangeEvent) => {
    const box = event.nativeEvent.layout;
    if (isSame(boxes[option], box)) return;
    if (option === current) {
      x.set(box.x);
      y.set(box.y);
      width.set(box.width);
      height.set(box.height);
    }
    setBoxes((all) => ({ ...all, [option]: box }));
  };

  return { marker: { current, isReady: current !== null && current in boxes, boxes, x, y, width, height }, track };
}

function isSame(a: LayoutRectangle | undefined, b: LayoutRectangle): boolean {
  return a?.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height;
}
