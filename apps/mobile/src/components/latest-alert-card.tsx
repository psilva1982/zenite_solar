import { Text, View } from "react-native";

import { errorText, type AlertsView, type AppError } from "@zenite/core";
import { AlertItem, Button, ButtonText, Card, Heading } from "@zenite/ui";

interface LatestAlertCardProps {
  alerts: AlertsView;
  error: AppError | null;
  onOpen: () => void;
}

export function LatestAlertCard({ alerts: { items, listNote, staleNote }, error, onOpen }: LatestAlertCardProps) {
  const [latest] = items;
  const note = error ? errorText(error) : listNote;

  return (
    <Card label="Alertas">
      <View className="flex-row items-center justify-between gap-3">
        <Heading size="section">Alertas</Heading>
        <Button variant="plain" onPress={onOpen}>
          <ButtonText>Ver todos</ButtonText>
        </Button>
      </View>
      {latest && <AlertItem name={latest.name} summary={latest.summary} tone="inset" />}
      {note && <Text className="font-normal text-[13px] leading-[18px] text-ink-muted">{note}</Text>}
      {staleNote && <Text className="font-normal text-[12px] text-ink-muted">{staleNote}</Text>}
    </Card>
  );
}
