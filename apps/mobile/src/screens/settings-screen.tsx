import { Alert, Text, View } from "react-native";

import { useAccount, useIsSlow, useRefreshAll, useSession, useSettingsForm } from "@zenite/core";
import {
  Button,
  ButtonText,
  Card,
  CardSkeleton,
  DetailList,
  Heading,
  IntervalPicker,
  LiveText,
  Screen,
  SlowHint,
  TariffField,
} from "@zenite/ui";

import { RetryPanel } from "@/components/retry-panel";
import { MAIN_NAV_SPACE } from "@/navigation/main-nav";

export function SettingsScreen() {
  const { signOut } = useSession();
  const { refresh, isRefreshing } = useRefreshAll();
  const { email, server, session } = useAccount();
  const { settings, error, isLoading, tariff, interval } = useSettingsForm();
  const isSlow = useIsSlow(isLoading);

  const confirmSignOut = () =>
    Alert.alert("Sair deste aparelho?", "Para entrar de novo, use a sua conta Solarman.", [
      { text: "Cancelar", style: "cancel" },
      { text: "Sair", style: "destructive", onPress: () => void signOut() },
    ]);

  return (
    <Screen bottomSpace={MAIN_NAV_SPACE} refreshing={isRefreshing} onRefresh={refresh}>
      <View className="gap-0.5">
        <Heading size="screen">Ajustes</Heading>
        <Text className="font-normal text-[13px] text-ink-muted">Valem para o app e para o painel web</Text>
      </View>
      <Card label="Conta" className="py-1.5">
        <DetailList
          rows={[
            { label: "Conta Solarman", value: email },
            { label: "Servidor", value: server },
            { label: "Sessão", value: session },
          ]}
        />
      </Card>
      {error && <RetryPanel error={error} />}
      {isLoading && <CardSkeleton lines={4} />}
      {settings && (
        <>
          <Card label="Tarifa">
            <TariffField value={settings.tariff} onSave={tariff.save} status={tariff.status} errorText={tariff.errorText} />
          </Card>
          <Card label="Atualização">
            <Text className="font-semibold text-[14px] text-ink">Intervalo de atualização</Text>
            <IntervalPicker value={interval.value} onChange={interval.save} />
            <Text className="font-normal text-[12px] leading-[17px] text-ink-muted">{settings.quotaText}</Text>
            <LiveText text={interval.errorText} tone="danger" />
          </Card>
        </>
      )}
      <Button variant="plain" onPress={confirmSignOut} className="self-center">
        <ButtonText>Sair deste aparelho</ButtonText>
      </Button>
      <SlowHint visible={isSlow} />
    </Screen>
  );
}
