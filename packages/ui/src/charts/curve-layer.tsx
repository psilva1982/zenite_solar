import type { PropsWithChildren } from "react";
import { Svg } from "react-native-svg";

/** Room on the sides for the last reading, outside the area of the chart, so that the line still goes from edge to edge. */
export const BLEED = 8;

type CurveLayerProps = PropsWithChildren<{
  /** Of the area of the chart, without the room on the sides. */
  width: number;
  height: number;
}>;

/** One of the drawings of the curve. All of them have the same coordinates, to be one over the other. */
export function CurveLayer({ width, height, children }: CurveLayerProps) {
  const outerWidth = width + 2 * BLEED;
  return (
    <Svg width={outerWidth} height={height} viewBox={`${-BLEED} 0 ${outerWidth} ${height}`}>
      {children}
    </Svg>
  );
}
