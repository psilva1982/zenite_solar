import "../../global.css";

import { SplashScreen } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useState } from "react";

import { readApiUrl, SessionProvider } from "@zenite/core";
import { useAppFonts } from "@zenite/ui";

import { RootNavigator } from "@/navigation/root-navigator";
import { forgetPhone, showNoticesWithAppOpen } from "@/notices/push-registration";
import { InvalidServerScreen } from "@/screens/invalid-server-screen";
import { secureTokenStore } from "@/session/secure-token-store";
import { useAppFocus } from "@/setup/use-app-focus";

SplashScreen.preventAutoHideAsync();
showNoticesWithAppOpen();

export const unstable_settings = { anchor: "(tabs)" };

export default function RootLayout() {
  const areFontsReady = useAppFonts();
  const [apiUrl] = useState(() => readApiUrl(process.env.EXPO_PUBLIC_API_URL, { requireHttps: !__DEV__ }));
  useAppFocus();

  if (!areFontsReady) return null;
  return (
    <>
      <StatusBar style="dark" />
      {apiUrl === null ? (
        <InvalidServerScreen />
      ) : (
        <SessionProvider apiUrl={apiUrl} client="mobile" tokenStore={secureTokenStore} onSignOut={forgetPhone}>
          <RootNavigator />
        </SessionProvider>
      )}
    </>
  );
}
