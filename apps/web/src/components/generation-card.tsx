import { useState } from "react";

import { currentSelection, useGenerationView, usePlantToday } from "@zenite/core";
import { CardSkeleton, type PeriodOption } from "@zenite/ui";

import { openHistory } from "@/navigation/history-address";

import { GenerationChart } from "./generation-chart";
import { PanelSection } from "./panel-section";
import { PeriodChoice } from "./period-choice";
import { RetryPanel } from "./retry-panel";

interface GenerationCardProps {
  /** Place in the sequence of the page. */
  order: number;
}

/** The current day, month or year, or everything. The rest is in the history. */
export function GenerationCard({ order }: GenerationCardProps) {
  const [period, setPeriod] = useState<PeriodOption>("year");
  const selection = currentSelection(period, usePlantToday());
  const { view, outline, turn, error } = useGenerationView({ selection, tariffPerKwh: null });
  const shown = view ?? outline;

  return (
    <PanelSection
      title="Geração"
      subtitle={view?.subtitle ?? ""}
      aside={<PeriodChoice value={period} onChange={setPeriod} tone="canvas" />}
      basis={520}
      grow={3}
      order={order}
    >
      {shown ? (
        <GenerationChart view={shown} height={230} size="output" isWaiting={!view} turn={turn} onSelect={openHistory} />
      ) : error ? (
        <RetryPanel error={error} />
      ) : (
        <CardSkeleton lines={6} />
      )}
    </PanelSection>
  );
}
