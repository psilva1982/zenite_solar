import type { TextProps } from "react-native";
import { interpolateColor, useAnimatedStyle } from "react-native-reanimated";

import { colors } from "../theme/tokens";

import { AnimatedText } from "./animated";
import { useCover } from "./use-cover";
import type { MarkerState } from "./use-marker";

interface MarkedTextProps extends TextProps {
  marker: MarkerState;
  option: string;
  /** Color away from the marker, and over it. */
  from: keyof typeof colors;
  to: keyof typeof colors;
}

/** Label of an option. Its color follows the marker, for it to be readable all the way. */
export function MarkedText({ marker, option, from, to, ...props }: MarkedTextProps) {
  const cover = useCover(marker, option);
  const range = [colors[from], colors[to]];
  const style = useAnimatedStyle(() => ({ color: interpolateColor(cover.get(), [0, 1], range) }));

  return <AnimatedText {...props} style={style} />;
}
