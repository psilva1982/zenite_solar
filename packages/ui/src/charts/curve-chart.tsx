import { useState } from "react";
import { View } from "react-native";
import { Circle, Path, Svg } from "react-native-svg";

import { colors } from "../theme/tokens";

import { AxisLabel } from "./axis-label";
import { EmptyChart } from "./empty-chart";

interface Point {
  /** From 0 to 1, left to right and bottom to top. */
  x: number;
  y: number;
}

export interface CurveChartProps {
  curve: {
    /** Parts of the line, apart where there are no readings. */
    segments: Point[][];
    last: Point | null;
    ticks: { x: number; label: string }[];
    description: string;
    isEmpty: boolean;
  };
  height?: number;
}

/** Width before the first layout. */
const INITIAL_WIDTH = 400;
/** Room for the line and for the last reading, which are thicker than a point. */
const MARGIN = 10;
/** Room on the sides for the last reading, outside the area of the chart, so that the line still goes from edge to edge. */
const BLEED = 8;
const GRID_LINES = [0, 1 / 3, 2 / 3];

export function CurveChart({ curve, height = 140 }: CurveChartProps) {
  const [width, setWidth] = useState(INITIAL_WIDTH);
  const { segments, last, ticks, description, isEmpty } = curve;

  if (isEmpty) return <EmptyChart height={height} />;

  const baseline = height - MARGIN;
  const toX = (x: number) => round(x * width);
  const toY = (y: number) => round(baseline - y * (baseline - MARGIN));

  const parts = segments.map((points) => {
    const line = points.map(({ x, y }, index) => `${index === 0 ? "M" : "L"}${toX(x)} ${toY(y)}`).join("");
    const area = `${line}L${toX(points.at(-1)?.x ?? 0)} ${baseline}L${toX(points[0]?.x ?? 0)} ${baseline}Z`;
    return { line, area };
  });

  return (
    <View className="gap-2.5">
      <View
        accessible
        role="img"
        aria-label={description}
        style={{ height }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        <Svg
          width={width + 2 * BLEED}
          height={height}
          viewBox={`${-BLEED} 0 ${width + 2 * BLEED} ${height}`}
          style={{ marginLeft: -BLEED }}
        >
          <Path d={GRID_LINES.map((y) => `M0 ${toY(y)}H${width}`).join("")} stroke={colors.line} strokeWidth={1} />
          {parts.map(({ area }) => (
            <Path key={area} testID="curve-area" d={area} fill={colors["curve-fill"]} />
          ))}
          {parts.map(({ line }) => (
            <Path
              key={line}
              testID="curve-line"
              d={line}
              fill="none"
              stroke={colors.accent}
              strokeWidth={3}
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          ))}
          {last && (
            <>
              <Path d={`M${toX(last.x)} ${toY(last.y)}V${baseline}`} stroke={colors.ink} strokeWidth={1} strokeDasharray="3 3" />
              <Circle
                testID="curve-last"
                cx={toX(last.x)}
                cy={toY(last.y)}
                r={6}
                fill={colors.ink}
                stroke={colors.surface}
                strokeWidth={2}
              />
            </>
          )}
        </Svg>
      </View>
      <View aria-hidden className="h-4">
        {ticks.map(({ x, label }) => (
          <AxisLabel key={label} label={label} position={x} />
        ))}
      </View>
    </View>
  );
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}
