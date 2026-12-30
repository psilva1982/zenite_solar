import { router } from "expo-router";
import { Text } from "react-native";

import { errorText, type AlertsState } from "@zenite/core";
import { AlertItem, AlertStateCard, CardSkeleton, FOCUS_RING } from "@zenite/ui";

import { PanelLink } from "./panel-link";
import { PanelSection } from "./panel-section";

interface AlertsCardProps {
  alerts: AlertsState;
  /** Place in the sequence of the page. */
  order: number;
}

/** State of the equipment and the latest alert. The others are with the inverter. */
export function AlertsCard({ alerts: { view, error, isLoading }, order }: AlertsCardProps) {
  const latest = view?.items[0];
  const note = error ? errorText(error) : view?.listNote;

  return (
    <PanelSection title="Alertas" basis={260} order={order}>
      {isLoading && <CardSkeleton lines={2} />}
      {view && <AlertStateCard {...view.state} size="inset" />}
      {latest && <AlertItem name={latest.name} summary={latest.summary} tone="inset" />}
      {note && <Text className="font-normal text-[13px] leading-[18px] text-ink-muted">{note}</Text>}
      {view?.staleNote && <Text className="font-normal text-[13px] text-ink-muted">{view.staleNote}</Text>}
      <PanelLink href="/inverter" onPress={() => router.push("/inverter")} className={`min-h-[44px] self-start rounded-lg ${FOCUS_RING}`} faceClassName="flex-1 justify-center">
        <Text className="font-medium text-[14px] text-ink underline">Ver histórico de alertas</Text>
      </PanelLink>
    </PanelSection>
  );
}
