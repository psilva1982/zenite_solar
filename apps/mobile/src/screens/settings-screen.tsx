import { Alert, Text } from "react-native";

import { useAccount, useIsSlow, useRefreshAll, useSession, useSettingsForm } from "@zenite/core";
import {
  Button,
  ButtonText,
  Card,
  CardSkeleton,
  DetailList,
  Entrance,
  EntranceGroup,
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
    <EntranceGroup kind="opening">
      <Screen bottomSpace={MAIN_NAV_SPACE} refreshing={isRefreshing} onRefresh={refresh} hasBackground={false}>
        <Entrance name="title" order={0} className="gap-0.5">
          <Heading size="screen">Ajustes</Heading>
          <Text className="font-normal text-[13px] text-ink-muted">Valem para o app e para o painel web</Text>
        </Entrance>
        <Entrance name="account" order={1}>
          <Card label="Conta" className="py-1.5">
            <DetailList
              rows={[
                { label: "Conta Solarman", value: email },
                { label: "Servidor", value: server },
                { label: "Sessão", value: session },
              ]}
            />
          </Card>
        </Entrance>
        {error && <RetryPanel error={error} />}
        {isLoading && <CardSkeleton lines={4} />}
        {settings && (
          <>
            <Entrance name="tariff" order={2}>
              <Card label="Tarifa">
                <TariffField value={settings.tariff} onSave={tariff.save} status={tariff.status} errorText={tariff.errorText} />
              </Card>
            </Entrance>
            <Entrance name="interval" order={3}>
              <Card label="Atualização">
                <Text className="font-semibold text-[14px] text-ink">Intervalo de atualização</Text>
                <IntervalPicker value={interval.value} onChange={interval.save} />
                <Text className="font-normal text-[12px] leading-[17px] text-ink-muted">{settings.quotaText}</Text>
                <LiveText text={interval.errorText} tone="danger" />
              </Card>
            </Entrance>
          </>
        )}
        <Entrance name="sign-out" order={4}>
          <Button variant="plain" align="center" onPress={confirmSignOut}>
            <ButtonText>Sair deste aparelho</ButtonText>
          </Button>
        </Entrance>
        <SlowHint visible={isSlow} />
      </Screen>
    </EntranceGroup>
  );
}
