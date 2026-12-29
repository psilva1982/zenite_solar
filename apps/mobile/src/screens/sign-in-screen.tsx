import { useState } from "react";
import { Text, View } from "react-native";

import { AppError, errorText, useSession } from "@zenite/core";
import { Logo, Screen, SignInForm } from "@zenite/ui";

import { RoofHeader } from "@/components/roof-header";

export function SignInScreen() {
  const { signIn, endedMessage } = useSession();
  const [failure, setFailure] = useState<string | null>(null);

  const submit = async (email: string, password: string) => {
    setFailure(null);
    try {
      await signIn(email, password);
    } catch (error) {
      setFailure(errorText(error instanceof AppError ? error : new AppError("server_error")));
    }
  };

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
        <SignInForm onSubmit={submit} error={failure ?? endedMessage} footnote="O app não guarda a sua senha." />
      </View>
    </Screen>
  );
}
