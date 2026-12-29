import { router } from "expo-router";
import { View } from "react-native";

import { buildInverterView, buildOverviewView, useAlertsView, useInverter, usePlantSituation, useRefreshAll } from "@zenite/core";
import { Button, ButtonText, CardSkeleton, Icon, IconButton, StatCard } from "@zenite/ui";

import { AlertsCard } from "@/components/alerts-card";
import { CardGrid } from "@/components/card-grid";
import { GenerationCard } from "@/components/generation-card";
import { MeasurementsCard } from "@/components/measurements-card";
import { PanelPage } from "@/components/panel-page";
import { PanelRow } from "@/components/panel-row";
import { PlantCard } from "@/components/plant-card";
import { RetryPanel } from "@/components/retry-panel";
import { TodayCurveCard } from "@/components/today-curve-card";

export function OverviewScreen() {
  const plant = usePlantSituation();
  const alerts = useAlertsView(plant);
  const { data: inverter, error: inverterError } = useInverter();
  const { refresh, isRefreshing } = useRefreshAll();
  const { overview, situation, error, isLoading, now } = plant;

  const view = overview && situation && buildOverviewView(overview, situation, now);
  const inverterView = inverter && overview && situation && buildInverterView({ inverter, overview, situation, now });

  const actions = (
    <View className="flex-row gap-2.5">
      <Button variant="surface" onPress={refresh} isDisabled={isRefreshing}>
        <Icon name="refresh" />
        <ButtonText>Atualizar</ButtonText>
      </Button>
      <IconButton icon="bell" label="Alertas" onPress={() => router.push("/inverter")} />
    </View>
  );

  return (
    <PanelPage title="Visão geral" subtitle={view?.panelSubtitle ?? null} actions={actions} plant={plant} isLoading={isLoading}>
      {error && <RetryPanel error={error} />}
      {isLoading && (
        <>
          <CardGrid>
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
            <CardSkeleton lines={3} />
          </CardGrid>
          <CardSkeleton lines={8} />
        </>
      )}
      {view && (
        <>
          <CardGrid>
            <StatCard title={view.power.title} quantity={view.power.quantity} note={describeTag(view.power.tag)} tone="dark" size="panel" />
            <StatCard {...view.today} size="panel" />
            <StatCard {...view.month} size="panel" />
            <StatCard {...view.savings} size="panel" />
          </CardGrid>
          <PanelRow>
            <GenerationCard />
            <PlantCard facts={inverterView?.plant ?? null} />
          </PanelRow>
          <PanelRow>
            <TodayCurveCard power={view.power} />
            <MeasurementsCard table={inverterView?.table ?? null} error={inverterError} />
            <AlertsCard alerts={alerts} />
          </PanelRow>
        </>
      )}
    </PanelPage>
  );
}

/** "Pico de hoje 4,10 kW às 12:05" */
function describeTag(tag: ReturnType<typeof buildOverviewView>["power"]["tag"]) {
  return tag && { lead: tag.label, strong: tag.value, text: tag.detail ?? "" };
}
