import type { ReactNode } from "react";
import { useAnimatedStyle } from "react-native-reanimated";

import { AnimatedView } from "./animated";
import { useCover } from "./use-cover";
import type { MarkerState } from "./use-marker";

interface MarkedSwapProps {
  marker: MarkerState;
  option: string;
  off: ReactNode;
  on: ReactNode;
}

/** Two drawings of the same icon, one over the other. The marker reveals the second one. */
export function MarkedSwap({ marker, option, off, on }: MarkedSwapProps) {
  const cover = useCover(marker, option);
  const offStyle = useAnimatedStyle(() => ({ opacity: 1 - cover.get() }));
  const onStyle = useAnimatedStyle(() => ({ opacity: cover.get() }));

  return (
    <AnimatedView>
      <AnimatedView style={offStyle}>{off}</AnimatedView>
      <AnimatedView className="absolute inset-0" style={onStyle}>
        {on}
      </AnimatedView>
    </AnimatedView>
  );
}
