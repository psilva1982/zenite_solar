import { Text, View } from "react-native";

import { useSignInForm } from "@zenite/core";
import { Logo, Screen, SignInForm } from "@zenite/ui";

import { RoofHeader } from "@/components/roof-header";

export function SignInScreen() {
  const { submit, errorText } = useSignInForm();

  return (
    <Screen isFullBleed>
      <RoofHeader />
      <Logo />
      <View className="mt-auto gap-2 pt-[260px]">
        <Text role="heading" aria-level={1} className="font-light text-[32px] leading-[37px] text-ink">
          {"Quanto o seu telhado\n"}
          <Text className="font-normal text-accent-text">gera hoje.</Text>
        </Text>
        <Text className="pb-1 font-normal text-[14px] leading-[20px] text-ink-muted">
          Entre com a sua conta Solarman para ver a produção da sua casa.
        </Text>
        <SignInForm onSubmit={submit} error={errorText} footnote="O app não guarda a sua senha." />
      </View>
    </Screen>
  );
}
