import { SplashScreen, Stack } from "expo-router";
import { useEffect } from "react";

import { useSession } from "@zenite/core";
import { colors } from "@zenite/ui";

import { useNoticeTap } from "@/notices/use-notice-tap";
import { usePushRegistration } from "@/notices/use-push-registration";

/** Without a session, only the login exists. The opening screen stays until it is known whether there is one. */
export function RootNavigator() {
  const { status } = useSession();
  const isLoading = status === "loading";
  const isSignedIn = status === "signed_in";
  usePushRegistration();
  useNoticeTap();

  useEffect(() => {
    if (!isLoading) SplashScreen.hide();
  }, [isLoading]);

  if (isLoading) return null;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Protected guard={isSignedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="alerts" />
      </Stack.Protected>
      <Stack.Protected guard={!isSignedIn}>
        <Stack.Screen name="sign-in" options={{ animation: "fade" }} />
      </Stack.Protected>
    </Stack>
  );
}
