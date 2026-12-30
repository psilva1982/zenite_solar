import { router } from "expo-router";

import { useAlertsView, useInverterView, usePlantSituation } from "@zenite/core";
import { Card, CardSkeleton, DetailList, Entrance, Heading, MeasurementCard, StatusLine } from "@zenite/ui";

import { CardGrid } from "@/components/card-grid";
import { LatestAlertCard } from "@/components/latest-alert-card";
import { PlantScreen } from "@/components/plant-screen";
import { RetryPanel } from "@/components/retry-panel";

export function InverterScreen() {
  const plant = usePlantSituation();
  const { view, error: inverterError, isLoading: isWaiting } = useInverterView(plant);
  const alerts = useAlertsView(plant);
  const { situation } = plant;
  const error = plant.error ?? inverterError;
  const isLoading = !error && isWaiting;

  const header = (
    <Entrance name="title" order={0} className="gap-0.5">
      <Heading size="screen">Inversor</Heading>
      {view && situation && <StatusLine {...situation.status} title={view.subtitle} detail={null} />}
    </Entrance>
  );

  return (
    <PlantScreen plant={plant} header={header} isLoading={isLoading} hasBackground={false}>
      {error && <RetryPanel error={error} />}
      {isLoading && (
        <>
          <CardGrid>
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
          </CardGrid>
          <CardSkeleton lines={3} />
        </>
      )}
      {view && (
        <>
          <CardGrid entrance={{ name: "string", firstOrder: 1 }}>
            {view.strings.map((string) => (
              <MeasurementCard key={string.title} {...string} />
            ))}
          </CardGrid>
          <Entrance name="output" order={3}>
            <MeasurementCard {...view.output} tone="dark" />
          </Entrance>
          <Entrance name="equipment" order={4}>
            <Card label="Equipamentos" className="py-1.5">
              <DetailList rows={view.highlights} />
            </Card>
          </Entrance>
        </>
      )}
      {alerts.view && (
        <Entrance name="alerts" order={5}>
          <LatestAlertCard alerts={alerts.view} error={alerts.error} onOpen={() => router.push("/alerts")} />
        </Entrance>
      )}
    </PlantScreen>
  );
}
