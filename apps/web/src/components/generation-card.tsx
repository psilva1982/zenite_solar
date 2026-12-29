import { useState } from "react";
import { Text } from "react-native";

import { buildGenerationView, currentSelection, isKept, useGeneration, useNow, usePlantToday } from "@zenite/core";
import { CardSkeleton, PeriodChart, QuantityText, type PeriodOption } from "@zenite/ui";

import { openHistory } from "@/navigation/history-address";
import { useIsWide } from "@/navigation/use-is-wide";

import { PanelSection } from "./panel-section";
import { PeriodChoice } from "./period-choice";
import { RetryPanel } from "./retry-panel";

/** The current day, month or year, or everything. The rest is in the history. */
export function GenerationCard() {
  const [period, setPeriod] = useState<PeriodOption>("year");
  const now = useNow();
  const isWide = useIsWide();
  const selection = currentSelection(period, usePlantToday());
  const { data: generation, error, dataUpdatedAt } = useGeneration(selection);
  const view =
    generation &&
    buildGenerationView({ generation, selection, tariffPerKwh: null, isKept: isKept({ dataUpdatedAt, error }, now), now });

  return (
    <PanelSection
      title="Geração"
      subtitle={view?.subtitle ?? ""}
      aside={<PeriodChoice value={period} onChange={setPeriod} tone="canvas" />}
      basis={520}
      grow={3}
    >
      {view ? (
        <>
          <QuantityText quantity={view.total} caption={view.panelTotalCaption} size="output" />
          <PeriodChart chart={view.chart} height={230} size={isWide ? "panel" : "phone"} onSelect={openHistory} />
          {view.staleNote && <Text className="font-normal text-[13px] text-ink-muted">{view.staleNote}</Text>}
        </>
      ) : error ? (
        <RetryPanel error={error} />
      ) : (
        <CardSkeleton lines={6} />
      )}
    </PanelSection>
  );
}
