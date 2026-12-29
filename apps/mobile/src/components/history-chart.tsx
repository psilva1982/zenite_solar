import { Text } from "react-native";

import type { GenerationView, PeriodSelection } from "@zenite/core";
import { PeriodChart, QuantityText } from "@zenite/ui";

interface HistoryChartProps {
  view: GenerationView;
  onSelect: (selection: PeriodSelection) => void;
}

export function HistoryChart({ view: { chart, total, totalCaption, staleNote }, onSelect }: HistoryChartProps) {
  return (
    <>
      <QuantityText quantity={total} caption={totalCaption} size="total" />
      <PeriodChart chart={chart} height={150} onSelect={onSelect} />
      {staleNote && <Text className="font-normal text-[12px] text-ink-muted">{staleNote}</Text>}
    </>
  );
}
