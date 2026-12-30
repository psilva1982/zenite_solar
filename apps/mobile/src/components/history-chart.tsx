import { Text } from "react-native";

import type { GenerationView, PeriodSelection } from "@zenite/core";
import { HoldSize, PeriodChart, QuantityText, type Turn } from "@zenite/ui";

interface HistoryChartProps {
  /** Of the period, or only its shape while it is on the way. */
  view: GenerationView;
  isWaiting: boolean;
  turn: Turn;
  onSelect: (selection: PeriodSelection) => void;
}

export function HistoryChart({ view, isWaiting, turn, onSelect }: HistoryChartProps) {
  const { chart, total, totalCaption, staleNote } = view;
  return (
    <HoldSize isHeld={isWaiting} isAnnounced className="gap-2.5">
      <QuantityText quantity={total} caption={totalCaption} size="total" turn={turn} isWaiting={isWaiting} />
      <PeriodChart chart={chart} height={150} isWaiting={isWaiting} onSelect={onSelect} />
      {staleNote && <Text className="font-normal text-[12px] text-ink-muted">{staleNote}</Text>}
    </HoldSize>
  );
}
