import { useState } from "react";
import { View } from "react-native";
import { Circle, Path } from "react-native-svg";

import { Appear } from "../motion/appear";
import { durations } from "../motion/motion-values";
import { Reveal } from "../motion/reveal";
import { colors } from "../theme/tokens";

import { AxisLabel } from "./axis-label";
import { BLEED, CurveLayer } from "./curve-layer";
import { EmptyChart } from "./empty-chart";

interface Point {
  /** From 0 to 1, left to right and bottom to top. */
  x: number;
  y: number;
}

export interface CurveChartProps {
  curve: {
    /** The curve of another day is drawn again. */
    day: string;
    /** Parts of the line, apart where there are no readings. */
    segments: Point[][];
    last: Point | null;
    ticks: { x: number; label: string }[];
    description: string;
    isEmpty: boolean;
  };
  height?: number;
  /** The curve of another day is on its way. There is only the grid. */
  isWaiting?: boolean;
}

/** Width before the first layout. */
const INITIAL_WIDTH = 400;
/** Room for the line and for the last reading, which are thicker than a point. */
const MARGIN = 10;
const GRID_LINES = [0, 1 / 3, 2 / 3];

export function CurveChart({ curve, height = 140, isWaiting = false }: CurveChartProps) {
  const [width, setWidth] = useState(INITIAL_WIDTH);
  const { day, segments, last, ticks, description, isEmpty } = curve;

  if (isEmpty && !isWaiting) return <EmptyChart height={height} />;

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
        aria-hidden={isWaiting}
        style={{ height }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
      >
        <View className="absolute top-0" style={{ left: -BLEED, width: width + 2 * BLEED }}>
          <CurveLayer width={width} height={height}>
            <Path
              testID="curve-grid"
              d={GRID_LINES.map((y) => `M0 ${toY(y)}H${width}`).join("")}
              stroke={colors.line}
              strokeWidth={1}
            />
          </CurveLayer>
          {!isWaiting && (
            <View key={`line ${day}`} className="absolute left-0 top-0">
              <Reveal width={width + 2 * BLEED}>
                <CurveLayer width={width} height={height}>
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
                </CurveLayer>
              </Reveal>
            </View>
          )}
          {!isWaiting && last && (
            <Appear
              key={`end ${day}`}
              testID="curve-end"
              from={{ scale: 0 }}
              delay={durations.curve}
              className="absolute left-0 top-0"
              style={{ transformOrigin: `${toX(last.x) + BLEED}px ${toY(last.y)}px` }}
            >
              <CurveLayer width={width} height={height}>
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
              </CurveLayer>
            </Appear>
          )}
        </View>
      </View>
      <View aria-hidden className={`h-4 ${isWaiting ? "opacity-0" : ""}`}>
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
