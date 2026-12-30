import { useEffect, useRef, useState, type PropsWithChildren } from "react";
import { View } from "react-native";
import { Easing, useAnimatedStyle, useSharedValue, withSpring, withTiming } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";

import { AnimatedView } from "./animated";
import { durations, springs } from "./motion-values";
import { useIsStill } from "./use-is-still";

type CollapsibleProps = PropsWithChildren<{
  isOpen: boolean;
  /** Space between the items of the parent, which opens and closes too. */
  gap: number;
}>;

/** Something that comes and goes in a column, pushing what is below. */
export function Collapsible({ isOpen, gap, children }: CollapsibleProps) {
  const isStill = useIsStill();
  const [isMounted, setIsMounted] = useState(isOpen);
  const [lastChildren, setLastChildren] = useState(children);
  const wasOpen = useRef(isOpen);
  /** Part of the way, from closed to open. */
  const progress = useSharedValue(isOpen ? 1 : 0);
  const height = useSharedValue(0);
  /** Open and still, the content decides the height. */
  const isResting = useSharedValue(isOpen);

  if (isOpen && !isMounted) setIsMounted(true);
  if (!isOpen && isMounted && isStill) setIsMounted(false);
  if (isOpen && lastChildren !== children) setLastChildren(children);

  useEffect(() => {
    if (isStill || wasOpen.current === isOpen) return;
    wasOpen.current = isOpen;
    isResting.set(false);
    if (isOpen) {
      progress.set(
        withSpring(1, springs.standard, (isFinished) => {
          if (isFinished) isResting.set(true);
        }),
      );
    } else {
      progress.set(
        withTiming(0, { duration: durations.close, easing: Easing.out(Easing.cubic) }, (isFinished) => {
          if (isFinished) scheduleOnRN(setIsMounted, false);
        }),
      );
    }
  }, [isOpen, isStill, progress, isResting]);

  const style = useAnimatedStyle(() =>
    isStill || isResting.get()
      ? { height: "auto", marginBottom: 0 }
      : { height: height.get() * progress.get(), marginBottom: gap * (progress.get() - 1) },
  );

  if (!isMounted) return null;
  return (
    <AnimatedView
      testID="collapsible"
      {...(isOpen ? null : { inert: true, "aria-hidden": true })}
      className="overflow-hidden"
      style={[style, { pointerEvents: isOpen ? "auto" : "none" }]}
    >
      <View testID="collapsible-content" onLayout={({ nativeEvent }) => height.set(nativeEvent.layout.height)}>
        {isOpen ? children : lastChildren}
      </View>
    </AnimatedView>
  );
}
