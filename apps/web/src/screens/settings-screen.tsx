import { Text, View } from "react-native";

import { useAccount, useSettingsForm, useSignOut } from "@zenite/core";
import { Button, ButtonText, CardSkeleton, IntervalPicker, LiveText, StateDot, TariffField } from "@zenite/ui";

import { PanelPage } from "@/components/panel-page";
import { PanelRow } from "@/components/panel-row";
import { PanelSection } from "@/components/panel-section";
import { RetryPanel } from "@/components/retry-panel";

const BASIS = 480;

export function SettingsScreen() {
  const account = useAccount();
  const { settings, error, isLoading, tariff, interval } = useSettingsForm();
  const { leave, isLeaving, errorText } = useSignOut();

  return (
    <PanelPage title="Ajustes" subtitle="Valem para o painel e para o app" isLoading={isLoading}>
      {error && <RetryPanel error={error} />}
      {isLoading && <CardSkeleton lines={4} />}
      {settings && (
        <PanelRow>
          <PanelSection title="Tarifa" basis={BASIS} order={1}>
            <View className="w-full max-w-[320px]">
              <TariffField value={settings.tariff} onSave={tariff.save} status={tariff.status} errorText={tariff.errorText} />
            </View>
          </PanelSection>
          <PanelSection title="Atualização" basis={BASIS} order={2}>
            <Text className="font-normal text-[14px] text-ink-muted">Intervalo entre leituras</Text>
            <View className="w-full max-w-[320px]">
              <IntervalPicker value={interval.value} onChange={interval.save} />
            </View>
            <Text className="font-normal text-[13px] leading-[18px] text-ink-muted">{settings.quotaText}</Text>
            <LiveText text={interval.errorText} tone="danger" />
          </PanelSection>
        </PanelRow>
      )}
      <PanelRow>
        <PanelSection title="Conexão com a Solarman" basis={BASIS} order={3}>
          <View className="flex-row items-center gap-2">
            <StateDot tone={account.tone} />
            <Text className="shrink font-semibold text-[14px] text-ink">{account.summary}</Text>
          </View>
          <Text className="font-normal text-[13px] leading-[18px] text-ink-muted">
            App ID e App Secret ficam no servidor. A sua senha não é guardada: ao fim da sessão, você entra de novo.
          </Text>
        </PanelSection>
        <PanelSection title="Acesso" basis={BASIS} order={4}>
          <Text className="font-normal text-[13px] leading-[18px] text-ink-muted">
            Este navegador fica conectado ao painel até você sair.
          </Text>
          <Button variant="plain" align="start" onPress={leave} isDisabled={isLeaving} className="border border-ink">
            <ButtonText>Sair</ButtonText>
          </Button>
          {errorText && (
            <Text role="alert" className="font-medium text-[13px] text-danger">
              {errorText}
            </Text>
          )}
        </PanelSection>
      </PanelRow>
    </PanelPage>
  );
}
