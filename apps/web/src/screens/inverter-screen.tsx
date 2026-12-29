import { buildInverterView, useAlertsView, useInverter, usePlantSituation } from "@zenite/core";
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
  const { data: inverter, error: inverterError, isPending } = useInverter();
  const { overview, situation, now } = plant;

  const view = inverter && overview && situation && buildInverterView({ inverter, overview, situation, now });
  const error = plant.error ?? (inverter ? null : inverterError);
  const isLoading = !error && (plant.isLoading || isPending);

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
        <CardGrid>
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
            <PanelSection title="Equipamentos" basis={320}>
              <FactList rows={view.equipment} />
            </PanelSection>
          )}
          <AlertsTable alerts={alerts} />
        </PanelRow>
      )}
    </PanelPage>
  );
}
