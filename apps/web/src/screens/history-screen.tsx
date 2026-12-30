import { Text, View } from "react-native";

import { currentSelection, useHistory, usePlantSituation, usePlantToday } from "@zenite/core";
import { CardSkeleton, DataTable, Entrance, HoldSize, PeriodNavigator, SummaryList } from "@zenite/ui";

import { GenerationChart } from "@/components/generation-chart";
import { PanelPage } from "@/components/panel-page";
import { PanelRow } from "@/components/panel-row";
import { PanelSection } from "@/components/panel-section";
import { PeriodChoice } from "@/components/period-choice";
import { RetryPanel } from "@/components/retry-panel";
import { useHistoryAddress } from "@/navigation/history-address";

export function HistoryScreen() {
  const plant = usePlantSituation();
  const today = usePlantToday();
  const navigation = useHistoryAddress(today);
  const { selection, select, shift } = navigation;
  const { heading, canGoBack, canGoForward, view, outline, turn, error, isLoading } = useHistory(navigation);
  const shown = view ?? outline;
  const isWaiting = !view;

  const picker = <PeriodChoice value={selection.period} onChange={(period) => select(currentSelection(period, today))} />;

  return (
    <PanelPage title="Histórico" subtitle={view?.subtitle ?? null} actions={picker} plant={plant} isLoading={isLoading}>
      <PanelRow>
        <PanelSection title="Geração" isTitleHidden basis={520} grow={3} order={1}>
          <View className="w-full max-w-[320px]">
            <PeriodNavigator {...heading} canGoBack={canGoBack} canGoForward={canGoForward} onShift={shift} turn={turn} />
          </View>
          {isLoading && !shown && <CardSkeleton lines={8} />}
          {error && <RetryPanel error={error} />}
          {shown && <GenerationChart view={shown} height={260} size="total" isWaiting={isWaiting} turn={turn} onSelect={select} />}
        </PanelSection>
        {shown && (
          <Entrance name="summary" order={2} className="min-w-0 shrink grow basis-[280px]">
            <HoldSize isHeld={isWaiting} className="grow gap-3">
              <SummaryList label={shown.summary.title} rows={shown.summary.rows} showTitle isWaiting={isWaiting} />
              {shown.counterNote && <Text className="px-1 font-normal text-[13px] text-ink-muted">{shown.counterNote}</Text>}
            </HoldSize>
          </Entrance>
        )}
      </PanelRow>
      {shown?.table && (
        <PanelRow>
          <PanelSection title={isWaiting ? null : shown.table.title} basis={520} order={3}>
            <HoldSize isHeld={isWaiting}>
              <DataTable
                key={selection.date}
                label={shown.table.title}
                columns={shown.table.columns}
                rows={shown.table.rows}
                strongCell={0}
                isWaiting={isWaiting}
                onSelect={select}
              />
            </HoldSize>
          </PanelSection>
        </PanelRow>
      )}
    </PanelPage>
  );
}
