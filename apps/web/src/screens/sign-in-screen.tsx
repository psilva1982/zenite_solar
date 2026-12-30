import { useEffect } from "react";
import { ScrollView, Text, View } from "react-native";

import { useSignInForm } from "@zenite/core";
import { Logo, RoofImage, SignInForm } from "@zenite/ui";

import { useIsWide } from "@/navigation/use-is-wide";

export function SignInScreen() {
  const { submit, errorText } = useSignInForm();
  const isWide = useIsWide();

  useEffect(() => {
    document.title = "Entrar · Zênite";
  }, []);

  return (
    <View className="flex-1 flex-row bg-paper">
      <ScrollView role="main" className="flex-1" contentContainerStyle={{ flexGrow: 1, gap: 16, padding: isWide ? 40 : 20 }}>
        <Logo />
        <View className="grow items-center justify-center">
          <View className="w-full max-w-[340px] gap-6">
            <View className="gap-2">
              <Text role="heading" aria-level={1} className="font-medium text-[26px] text-ink">
                Entre na sua conta
              </Text>
              <Text className="font-normal text-[14px] text-ink-muted">Use o e-mail e a senha da sua conta Solarman</Text>
            </View>
            <SignInForm
              onSubmit={submit}
              error={errorText}
              footnote="O painel não guarda a sua senha, só o acesso que a Solarman devolve."
              variant="panel"
            />
          </View>
        </View>
      </ScrollView>
      {isWide && (
        <View className="flex-1">
          <RoofImage style={{ width: "100%", height: "100%" }} />
        </View>
      )}
    </View>
  );
}
