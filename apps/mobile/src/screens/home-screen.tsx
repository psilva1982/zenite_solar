import { router } from "expo-router";
import { View } from "react-native";

import { buildOverviewView, useAlertsView, usePlantSituation } from "@zenite/core";
import { CardSkeleton, Entrance, Heading, IconButton, StatCard, StatusLine } from "@zenite/ui";

import { AlertsRow } from "@/components/alerts-row";
import { CardGrid } from "@/components/card-grid";
import { PlantScreen } from "@/components/plant-screen";
import { PowerCard } from "@/components/power-card";
import { RetryPanel } from "@/components/retry-panel";

export function HomeScreen() {
  const plant = usePlantSituation();
  const alerts = useAlertsView(plant);
  const { overview, situation, error, now } = plant;
  const view = overview && situation && buildOverviewView(overview, situation, now);
  const openAlerts = () => router.push("/alerts");

  const header = (
    <Entrance name="title" order={0} className="flex-row items-center justify-between gap-3">
      <View className="shrink gap-0.5">
        <Heading size="screen">Minha usina</Heading>
        {situation && <StatusLine {...situation.status} />}
      </View>
      <IconButton icon="bell" label="Alertas" onPress={openAlerts} />
    </Entrance>
  );

  return (
    <PlantScreen plant={plant} header={header} isLoading={plant.isLoading} hasBackground={false}>
      {error && <RetryPanel error={error} />}
      {plant.isLoading && (
        <>
          <CardSkeleton lines={6} />
          <CardGrid>
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
          </CardGrid>
        </>
      )}
      {view && (
        <>
          <Entrance name="power" order={1}>
            <PowerCard power={view.power} />
          </Entrance>
          <CardGrid entrance={{ name: "number", firstOrder: 2 }}>
            <StatCard {...view.today} />
            <StatCard {...view.month} />
            <StatCard {...view.savings} tone="dark" />
            <StatCard {...view.total} />
          </CardGrid>
          <Entrance name="alerts" order={6}>
            <AlertsRow
              summary={alerts.view?.activeSummary ?? "Verificando"}
              detail={alerts.view?.staleNote ?? null}
              onPress={openAlerts}
            />
          </Entrance>
        </>
      )}
    </PlantScreen>
  );
}
