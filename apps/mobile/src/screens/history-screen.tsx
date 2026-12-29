import { useState } from "react";
import { Text } from "react-native";

import { currentSelection, useHistory, usePeriodNavigation, usePlantSituation, usePlantToday } from "@zenite/core";
import { Card, CardSkeleton, Heading, PeriodNavigator, PeriodPicker, SummaryList } from "@zenite/ui";

import { HistoryChart } from "@/components/history-chart";
import { PlantScreen } from "@/components/plant-screen";
import { RetryPanel } from "@/components/retry-panel";

export function HistoryScreen() {
  const plant = usePlantSituation();
  const today = usePlantToday();
  const [selection, setSelection] = useState(() => currentSelection("month", today));
  const navigation = usePeriodNavigation({ selection, onOpen: setSelection });
  const { heading, canGoBack, canGoForward, view, error, isLoading } = useHistory(navigation);

  return (
    <PlantScreen plant={plant} header={<Heading size="screen">Histórico</Heading>} isLoading={isLoading}>
      <PeriodPicker
        value={selection.period}
        onChange={(period) => navigation.select(currentSelection(period, today))}
      />
      <Card label="Geração">
        <PeriodNavigator {...heading} canGoBack={canGoBack} canGoForward={canGoForward} onShift={navigation.shift} />
        {isLoading && <CardSkeleton lines={5} />}
        {view && <HistoryChart view={view} onSelect={navigation.select} />}
      </Card>
      {error && <RetryPanel error={error} />}
      {view && (
        <>
          <SummaryList label={view.summary.title} rows={view.summary.rows.filter(({ panelOnly }) => !panelOnly)} />
          {view.counterNote && <Text className="px-1 font-normal text-[12px] text-ink-muted">{view.counterNote}</Text>}
        </>
      )}
    </PlantScreen>
  );
}
