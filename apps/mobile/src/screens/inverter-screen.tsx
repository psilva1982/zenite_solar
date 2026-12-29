import { router } from "expo-router";
import { View } from "react-native";

import { useAlertsView, useInverterView, usePlantSituation } from "@zenite/core";
import { Card, CardSkeleton, DetailList, Heading, MeasurementCard, StatusLine } from "@zenite/ui";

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
    <View className="gap-0.5">
      <Heading size="screen">Inversor</Heading>
      {view && situation && <StatusLine title={view.subtitle} detail={null} tone={situation.status.tone} />}
    </View>
  );

  return (
    <PlantScreen plant={plant} header={header} isLoading={isLoading}>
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
          <CardGrid>
            {view.strings.map((string) => (
              <MeasurementCard key={string.title} {...string} />
            ))}
          </CardGrid>
          <MeasurementCard {...view.output} tone="dark" />
          <Card label="Equipamentos" className="py-1.5">
            <DetailList rows={view.highlights} />
          </Card>
        </>
      )}
      {alerts.view && <LatestAlertCard alerts={alerts.view} error={alerts.error} onOpen={() => router.push("/alerts")} />}
    </PlantScreen>
  );
}
