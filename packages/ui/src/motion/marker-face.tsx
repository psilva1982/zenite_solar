import type { LayoutRectangle } from "react-native";
import { useAnimatedStyle } from "react-native-reanimated";

import { AnimatedView } from "./animated";
import type { MarkerState } from "./use-marker";

interface MarkerFaceProps {
  marker: MarkerState;
  /** Where to be on the first frame. */
  box: LayoutRectangle;
  className: string;
}

/** Only exists with a place to be in: a style that starts without one would be drawn at the corner for a frame. */
export function MarkerFace({ marker: { x, y, width, height }, box, className }: MarkerFaceProps) {
  const style = useAnimatedStyle(() => {
    const isPlaced = width.get() > 0;
    return {
      width: isPlaced ? width.get() : box.width,
      height: isPlaced ? height.get() : box.height,
      transform: [{ translateX: isPlaced ? x.get() : box.x }, { translateY: isPlaced ? y.get() : box.y }],
    };
  });

  return <AnimatedView testID="marker" aria-hidden className={`pointer-events-none absolute left-0 top-0 ${className}`} style={style} />;
}
