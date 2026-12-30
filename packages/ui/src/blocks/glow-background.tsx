import { useId } from "react";
import { View } from "react-native";
import { Defs, Ellipse, RadialGradient, Stop, Svg } from "react-native-svg";

import { colors } from "../theme/tokens";

import type { CardSize } from "./types";

/** Center and radii of the two lights of the design. */
const lights = {
  phone: [
    { color: colors.glow, cx: "100%", cy: "-5%", rx: 560, ry: 420 },
    { color: colors["glow-soft"], cx: "0%", cy: "105%", rx: 420, ry: 360 },
  ],
  panel: [
    { color: colors.glow, cx: "88%", cy: "-10%", rx: 1100, ry: 700 },
    { color: colors["glow-soft"], cx: "25%", cy: "115%", rx: 800, ry: 600 },
  ],
};

interface GlowBackgroundProps {
  size?: CardSize;
}

export function GlowBackground({ size = "phone" }: GlowBackgroundProps) {
  // Two screens may be in the same page, and the id of a gradient belongs to the whole page.
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");

  return (
    <View testID="glow" aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden bg-canvas">
      <Svg width="100%" height="100%">
        <Defs>
          {lights[size].map(({ color }, index) => (
            <RadialGradient key={color} id={`${id}${index}`} cx="50%" cy="50%" rx="50%" ry="50%" fx="50%" fy="50%">
              <Stop offset="0" stopColor={color} stopOpacity={1} />
              <Stop offset="0.7" stopColor={color} stopOpacity={0} />
            </RadialGradient>
          ))}
        </Defs>
        {lights[size].map(({ color, ...ellipse }, index) => (
          <Ellipse key={color} {...ellipse} fill={`url(#${id}${index})`} />
        ))}
      </Svg>
    </View>
  );
}
