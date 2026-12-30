import { useEffect, useRef } from "react";
import type { ViewProps } from "react-native";
import { useAnimatedStyle, useSharedValue, withDelay, withSpring } from "react-native-reanimated";

import { AnimatedView } from "./animated";
import { EXTENT_SWING, springFor, springs } from "./motion-values";
import { useIsStill } from "./use-is-still";

interface ExtentProps extends ViewProps {
  className?: string;
  axis: "width" | "height";
  /** Part of the parent, from 0 to 1. */
  ratio: number;
  /** Grows from nothing when it mounts, after these milliseconds. Without it, it mounts in place. */
  growsAfter?: number;
}

/** Something whose size is a number. When the number changes, it goes from the old size to the new one. */
export function Extent({ axis, ratio, growsAfter, style, ...props }: ExtentProps) {
  const isStill = useIsStill();
  const target = useRef(growsAfter === undefined ? ratio : null);
  const size = useSharedValue(growsAfter === undefined ? ratio : 0);

  useEffect(() => {
    if (target.current === ratio) return;
    const spring = withSpring(ratio, springFor(springs.slow, ratio - (target.current ?? 0), EXTENT_SWING));
    size.set(target.current === null && growsAfter ? withDelay(growsAfter, spring) : spring);
    target.current = ratio;
  }, [ratio, growsAfter, size]);

  const sizeStyle = useAnimatedStyle(() => {
    const part = isStill ? ratio : Math.max(size.get(), 0);
    return { [axis]: `${part * 100}%` };
  });

  return <AnimatedView {...props} style={[style, sizeStyle]} />;
}
