import { Text, View } from "react-native";

import { currentSelection, useHistory, usePlantSituation, usePlantToday } from "@zenite/core";
import { CardSkeleton, DataTable, PeriodChart, PeriodNavigator, QuantityText, SummaryList } from "@zenite/ui";

import { PanelPage } from "@/components/panel-page";
import { PanelRow } from "@/components/panel-row";
import { PanelSection } from "@/components/panel-section";
import { PeriodChoice } from "@/components/period-choice";
import { RetryPanel } from "@/components/retry-panel";
import { useHistoryAddress } from "@/navigation/history-address";
import { useIsWide } from "@/navigation/use-is-wide";

export function HistoryScreen() {
  const plant = usePlantSituation();
  const today = usePlantToday();
  const isWide = useIsWide();
  const navigation = useHistoryAddress(today);
  const { selection, select, shift } = navigation;
  const { heading, canGoBack, canGoForward, view, error, isLoading } = useHistory(navigation);

  const picker = <PeriodChoice value={selection.period} onChange={(period) => select(currentSelection(period, today))} />;

  return (
    <PanelPage title="Histórico" subtitle={view?.subtitle ?? null} actions={picker} plant={plant} isLoading={isLoading}>
      <PanelRow>
        <PanelSection title="Geração" isTitleHidden basis={520} grow={3}>
          <View className="w-full max-w-[320px]">
            <PeriodNavigator {...heading} canGoBack={canGoBack} canGoForward={canGoForward} onShift={shift} />
          </View>
          {isLoading && <CardSkeleton lines={8} />}
          {error && <RetryPanel error={error} />}
          {view && (
            <>
              <QuantityText quantity={view.total} caption={view.panelTotalCaption} size="total" />
              <PeriodChart chart={view.chart} height={260} size={isWide ? "panel" : "phone"} onSelect={select} />
              {view.staleNote && <Text className="font-normal text-[13px] text-ink-muted">{view.staleNote}</Text>}
            </>
          )}
        </PanelSection>
        {view && (
          <View className="min-w-0 shrink grow basis-[280px] gap-3">
            <SummaryList label={view.summary.title} rows={view.summary.rows} showTitle />
            {view.counterNote && <Text className="px-1 font-normal text-[13px] text-ink-muted">{view.counterNote}</Text>}
          </View>
        )}
      </PanelRow>
      {view?.table && (
        <PanelRow>
          <PanelSection title={view.table.title} basis={520}>
            <DataTable key={selection.date} label={view.table.title} columns={view.table.columns} rows={view.table.rows} strongCell={0} onSelect={select} />
          </PanelSection>
        </PanelRow>
      )}
    </PanelPage>
  );
}
