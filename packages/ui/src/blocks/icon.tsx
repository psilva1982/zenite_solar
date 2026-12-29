import type { ReactElement } from "react";
import { Circle, Path, Rect, Svg } from "react-native-svg";

import { colors } from "../theme/tokens";

import type { ColorName } from "./types";

const shapes = {
  home: <Path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z" />,
  overview: (
    <>
      <Rect x={3} y={3} width={7} height={7} rx={2} />
      <Rect x={14} y={3} width={7} height={7} rx={2} />
      <Rect x={3} y={14} width={7} height={7} rx={2} />
      <Rect x={14} y={14} width={7} height={7} rx={2} />
    </>
  ),
  history: <Path d="M4 20V10M10 20V4M16 20v-7M22 20H2" />,
  inverter: <Path d="M13 2 4 14h7l-1 8 9-12h-7z" />,
  settings: (
    <>
      <Path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12" />
      <Circle cx={16} cy={6} r={2} />
      <Circle cx={8} cy={12} r={2} />
      <Circle cx={18} cy={18} r={2} />
    </>
  ),
  bell: <Path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4" />,
  refresh: <Path d="M20 11a8 8 0 1 0-2.3 6.3M20 4v7h-7" />,
  previous: <Path d="M15 5l-7 7 7 7" />,
  next: <Path d="M9 5l7 7-7 7" />,
  arrow: <Path d="M5 12h14M13 6l6 6-6 6" />,
  eye: (
    <>
      <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <Circle cx={12} cy={12} r={3} />
    </>
  ),
  "eye-off": (
    <>
      <Path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <Circle cx={12} cy={12} r={3} />
      <Path d="M4 4l16 16" />
    </>
  ),
} satisfies Record<string, ReactElement>;

export type IconName = keyof typeof shapes;

interface IconProps {
  name: IconName;
  color?: ColorName;
  size?: number;
}

/** Always decorative: the control around it has the name. */
export function Icon({ name, color = "ink", size = 18 }: IconProps) {
  return (
    <Svg
      aria-hidden
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={colors[color]}
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {shapes[name]}
    </Svg>
  );
}
