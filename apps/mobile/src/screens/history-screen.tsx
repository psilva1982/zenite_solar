import { useState } from "react";
import { Text } from "react-native";

import { currentSelection, useHistory, usePeriodNavigation, usePlantSituation, usePlantToday } from "@zenite/core";
import { Card, CardSkeleton, Heading, HoldSize, PeriodNavigator, PeriodPicker, SummaryList } from "@zenite/ui";

import { HistoryChart } from "@/components/history-chart";
import { PlantScreen } from "@/components/plant-screen";
import { RetryPanel } from "@/components/retry-panel";

export function HistoryScreen() {
  const plant = usePlantSituation();
  const today = usePlantToday();
  const [selection, setSelection] = useState(() => currentSelection("month", today));
  const navigation = usePeriodNavigation({ selection, onOpen: setSelection });
  const { heading, canGoBack, canGoForward, view, outline, turn, error, isLoading } = useHistory(navigation);
  const shown = view ?? outline;

  return (
    <PlantScreen plant={plant} header={<Heading size="screen">Histórico</Heading>} isLoading={isLoading}>
      <PeriodPicker
        value={selection.period}
        onChange={(period) => navigation.select(currentSelection(period, today))}
      />
      <Card label="Geração">
        <PeriodNavigator {...heading} canGoBack={canGoBack} canGoForward={canGoForward} onShift={navigation.shift} turn={turn} />
        {isLoading && !shown && <CardSkeleton lines={5} />}
        {shown && <HistoryChart view={shown} isWaiting={!view} turn={turn} onSelect={navigation.select} />}
      </Card>
      {error && <RetryPanel error={error} />}
      {shown && (
        <HoldSize isHeld={!view} className="gap-3.5">
          <SummaryList
            label={shown.summary.title}
            rows={shown.summary.rows.filter(({ panelOnly }) => !panelOnly)}
            isWaiting={!view}
          />
          {shown.counterNote && <Text className="px-1 font-normal text-[12px] text-ink-muted">{shown.counterNote}</Text>}
        </HoldSize>
      )}
    </PlantScreen>
  );
}
