import { Text } from "react-native";

import type { GenerationView, PeriodSelection } from "@zenite/core";
import { BarChart, CurveChart, EmptyChart, QuantityText } from "@zenite/ui";

const HEIGHT = 150;
/** Above this many bars, there is no room for numbers over them. */
const MAX_BARS_WITH_TAGS = 12;

interface HistoryChartProps {
  view: GenerationView;
  onSelect: (selection: PeriodSelection) => void;
}

export function HistoryChart({ view, onSelect }: HistoryChartProps) {
  const { chart, total, totalCaption, staleNote } = view;

  return (
    <>
      <QuantityText quantity={total} caption={totalCaption} size="total" />
      {chart.kind === "bars" && (
        <BarChart
          {...chart}
          height={HEIGHT}
          gap={chart.bars.length > MAX_BARS_WITH_TAGS ? 3 : 6}
          showTags={chart.bars.length <= MAX_BARS_WITH_TAGS}
          onSelect={onSelect}
        />
      )}
      {chart.kind === "curve" && <CurveChart curve={chart.curve} height={HEIGHT} />}
      {chart.kind === "empty" && <EmptyChart height={HEIGHT} />}
      {staleNote && <Text className="font-normal text-[12px] text-ink-muted">{staleNote}</Text>}
    </>
  );
}
