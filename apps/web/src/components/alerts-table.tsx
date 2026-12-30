import { Text, View } from "react-native";

import type { AlertsState } from "@zenite/core";
import { CardSkeleton, DataTable } from "@zenite/ui";

import { PanelSection } from "./panel-section";
import { RetryPanel } from "./retry-panel";

const COLUMNS = ["Alerta", "Quando", "Nível", "Duração"];

interface AlertsTableProps {
  alerts: AlertsState;
  /** Place in the sequence of the page. */
  order: number;
}

/** Every alert of the month. */
export function AlertsTable({ alerts: { view, error, isLoading }, order }: AlertsTableProps) {
  const summary = view && (
    <View className="rounded-xl bg-canvas px-3 py-1.5">
      <Text className="font-normal text-[13px] text-ink">{view.activeSummary}</Text>
    </View>
  );

  return (
    <PanelSection title="Alertas" aside={summary} basis={480} grow={2} order={order}>
      {isLoading && <CardSkeleton lines={4} />}
      {error && <RetryPanel error={error} />}
      {view?.listNote && <Text className="font-normal text-[14px] leading-[20px] text-ink-muted">{view.listNote}</Text>}
      {view && view.items.length > 0 && (
        <DataTable
          label={`Alertas de ${view.month.toLowerCase()}`}
          columns={COLUMNS}
          rows={view.items.map(({ name, when, level, duration }) => ({ label: name, cells: [when, level, duration] }))}
        />
      )}
      {view?.staleNote && <Text className="font-normal text-[13px] text-ink-muted">{view.staleNote}</Text>}
    </PanelSection>
  );
}
