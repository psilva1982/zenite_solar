import { Text } from "react-native";

import type { GenerationView, PeriodSelection } from "@zenite/core";
import { HoldSize, PeriodChart, QuantityText, type Turn } from "@zenite/ui";

import { useIsWide } from "@/navigation/use-is-wide";

interface GenerationChartProps {
  /** Of the period, or only its shape while it is on the way. */
  view: GenerationView;
  height: number;
  /** Of the number. */
  size: "output" | "total";
  isWaiting: boolean;
  turn: Turn;
  onSelect: (selection: PeriodSelection) => void;
}

/** Total and chart of a period, in the overview and in the history. */
export function GenerationChart({ view, height, size, isWaiting, turn, onSelect }: GenerationChartProps) {
  const isWide = useIsWide();

  return (
    <HoldSize isHeld={isWaiting} isAnnounced className="gap-4">
      <QuantityText quantity={view.total} caption={view.panelTotalCaption} size={size} turn={turn} isWaiting={isWaiting} />
      <PeriodChart chart={view.chart} height={height} size={isWide ? "panel" : "phone"} isWaiting={isWaiting} onSelect={onSelect} />
      {view.staleNote && <Text className="font-normal text-[13px] text-ink-muted">{view.staleNote}</Text>}
    </HoldSize>
  );
}
