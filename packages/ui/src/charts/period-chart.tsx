import type { CardSize } from "../blocks/types";

import { BarChart, type BarChartProps } from "./bar-chart";
import { CurveChart, type CurveChartProps } from "./curve-chart";
import { EmptyChart } from "./empty-chart";

type Bars<T> = Pick<BarChartProps<T>, "bars" | "ticks" | "legend" | "description">;

export interface PeriodChartProps<T> {
  chart: ({ kind: "bars" } & Bars<T>) | { kind: "curve"; curve: CurveChartProps["curve"] } | { kind: "empty" };
  height: number;
  size?: CardSize;
  /** The data of another period is on its way. This one only keeps the room. */
  isWaiting?: boolean;
  onSelect: (target: T) => void;
}

/** Up to a year of months, the bars have room between them. */
const MAX_WIDE_BARS = 12;
const SHAPES: Record<CardSize, Record<"wide" | "narrow", Pick<BarChartProps<unknown>, "gap" | "radius">>> = {
  phone: { wide: { gap: 6, radius: 4 }, narrow: { gap: 3, radius: 4 } },
  panel: { wide: { gap: 10, radius: 12 }, narrow: { gap: 6, radius: 8 } },
};

/** Generation of a period: the bars of its parts, or the curve of a day. */
export function PeriodChart<T>({ chart, height, size = "phone", isWaiting = false, onSelect }: PeriodChartProps<T>) {
  switch (chart.kind) {
    case "bars": {
      const isWide = chart.bars.length <= MAX_WIDE_BARS;
      return (
        <BarChart
          {...chart}
          height={height}
          {...SHAPES[size][isWide ? "wide" : "narrow"]}
          showTags={isWide}
          isWaiting={isWaiting}
          onSelect={onSelect}
        />
      );
    }
    case "curve":
      return <CurveChart curve={chart.curve} height={height} isWaiting={isWaiting} />;
    case "empty":
      return <EmptyChart height={height} isWaiting={isWaiting} />;
  }
}
