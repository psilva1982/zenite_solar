import { useEffect, useState } from "react";
import type { ViewProps } from "react-native";
import { useAnimatedStyle, useSharedValue, withDelay, withSpring, withTiming } from "react-native-reanimated";

import { AnimatedView } from "./animated";
import { durations, springs } from "./motion-values";
import { useIsStill } from "./use-is-still";

export interface AppearProps extends ViewProps {
  className?: string;
  /** Where it starts, in pixels away from its place, and how big. */
  from: { x?: number; y?: number; scale?: number };
  spring?: keyof typeof springs;
  /** Milliseconds before it starts to move. */
  delay?: number;
  /** Without it, the content is in place from the start. */
  isMoving?: boolean;
}

/** Comes into place once, when it shows up. What changes later in its props does not move it again. */
export function Appear({ from, spring = "standard", delay = 0, isMoving = true, style, ...props }: AppearProps) {
  const isStill = useIsStill();
  const [start] = useState({ x: 0, y: 0, scale: 1, ...from, spring: springs[spring], delay, isMoving: isMoving && !isStill });
  const progress = useSharedValue(start.isMoving ? 0 : 1);
  const opacity = useSharedValue(start.isMoving ? 0 : 1);

  useEffect(() => {
    if (!start.isMoving) return;
    progress.set(withDelay(start.delay, withSpring(1, start.spring)));
    opacity.set(withDelay(start.delay, withTiming(1, { duration: durations.fade })));
  }, [start, progress, opacity]);

  const placeStyle = useAnimatedStyle(() => {
    const done = progress.get();
    return {
      opacity: opacity.get(),
      transform: [
        { translateX: start.x - start.x * done },
        { translateY: start.y - start.y * done },
        { scale: start.scale + (1 - start.scale) * done },
      ],
    };
  });

  return <AnimatedView {...props} style={[style, placeStyle]} />;
}
