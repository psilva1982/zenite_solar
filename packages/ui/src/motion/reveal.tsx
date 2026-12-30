import { useEffect, type PropsWithChildren } from "react";
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";

import { AnimatedView } from "./animated";
import { durations } from "./motion-values";
import { useIsStill } from "./use-is-still";

type RevealProps = PropsWithChildren<{
  /** Of the content, in pixels. */
  width: number;
}>;

/** Uncovers its content from left to right when it mounts. */
export function Reveal({ width, children }: RevealProps) {
  const isStill = useIsStill();
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.set(withTiming(1, { duration: durations.curve, easing: Easing.inOut(Easing.quad) }));
  }, [progress]);

  const style = useAnimatedStyle(() => ({ width: width * (isStill ? 1 : progress.get()) }));

  return (
    <AnimatedView testID="reveal" className="overflow-hidden" style={style}>
      {children}
    </AnimatedView>
  );
}
