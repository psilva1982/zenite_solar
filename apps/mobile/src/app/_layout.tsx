import "../../global.css";

import { Slot, SplashScreen } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";

import { useAppFonts } from "@zenite/ui";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const areFontsReady = useAppFonts();

  useEffect(() => {
    if (areFontsReady) SplashScreen.hide();
  }, [areFontsReady]);

  if (!areFontsReady) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Slot />
    </>
  );
}
