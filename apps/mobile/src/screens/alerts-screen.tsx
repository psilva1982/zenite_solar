import { router } from "expo-router";
import { Text, View } from "react-native";

import { useAlertsView, usePlantSituation } from "@zenite/core";
import { AlertItem, AlertStateCard, CardSkeleton, Heading, IconButton } from "@zenite/ui";

import { PlantScreen } from "@/components/plant-screen";
import { RetryPanel } from "@/components/retry-panel";
import { MainNav } from "@/navigation/main-nav";

function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

export function AlertsScreen() {
  const plant = usePlantSituation();
  const { view, error: listError, isLoading } = useAlertsView(plant);
  const error = plant.error ?? listError;

  const header = (
    <View className="flex-row items-center gap-3">
      <IconButton icon="previous" label="Voltar" onPress={goBack} />
      <Heading size="screen">Alertas</Heading>
    </View>
  );

  return (
    <View className="flex-1">
      <PlantScreen plant={plant} header={header} isLoading={isLoading}>
        {isLoading && <CardSkeleton lines={2} />}
        {view && <AlertStateCard {...view.state} />}
        {error && <RetryPanel error={error} />}
        {view && !error && (
          <>
            <Text role="heading" aria-level={2} className="px-1 font-medium text-[14px] text-ink-muted">
              {view.month}
            </Text>
            {view.listNote && <Text className="px-1 font-normal text-[14px] leading-[20px] text-ink">{view.listNote}</Text>}
            {view.items.map(({ id, name, level, summary }) => (
              <AlertItem key={id} name={name} level={level} summary={summary} />
            ))}
            {view.staleNote && <Text className="px-1 font-normal text-[12px] text-ink-muted">{view.staleNote}</Text>}
          </>
        )}
      </PlantScreen>
      <MainNav onNavigate={(href) => router.dismissTo(href)} />
    </View>
  );
}
