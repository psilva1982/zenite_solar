import { useAlertsView, useInverterView, usePlantSituation } from "@zenite/core";
import { CardSkeleton, MeasurementCard } from "@zenite/ui";

import { AlertsTable } from "@/components/alerts-table";
import { CardGrid } from "@/components/card-grid";
import { FactList } from "@/components/fact-list";
import { PanelPage } from "@/components/panel-page";
import { PanelRow } from "@/components/panel-row";
import { PanelSection } from "@/components/panel-section";
import { RetryPanel } from "@/components/retry-panel";

export function InverterScreen() {
  const plant = usePlantSituation();
  const alerts = useAlertsView(plant);
  const { view, error: inverterError, isLoading: isWaiting } = useInverterView(plant);
  const error = plant.error ?? inverterError;
  const isLoading = !error && isWaiting;

  return (
    <PanelPage title="Inversor" subtitle={view?.subtitle ?? null} plant={plant} isLoading={isLoading}>
      {error && <RetryPanel error={error} />}
      {isLoading && (
        <CardGrid>
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
          <CardSkeleton lines={3} />
        </CardGrid>
      )}
      {view && (
        <CardGrid entrance={{ name: "measurement", firstOrder: 1 }}>
          {view.strings.map((string) => (
            <MeasurementCard key={string.title} {...string} size="panel" />
          ))}
          <MeasurementCard {...view.output} tone="dark" size="panel" />
          <MeasurementCard {...view.temperature} size="panel" />
        </CardGrid>
      )}
      {!plant.error && (
        <PanelRow>
          {view && (
            <PanelSection title="Equipamentos" basis={320} order={5}>
              <FactList rows={view.equipment} />
            </PanelSection>
          )}
          <AlertsTable alerts={alerts} order={6} />
        </PanelRow>
      )}
    </PanelPage>
  );
}
