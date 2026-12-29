import "../../global.css";

import { useState } from "react";

import { INVALID_API_URL_TEXT, readApiUrl, SessionProvider } from "@zenite/core";
import { CenteredMessage, useAppFonts } from "@zenite/ui";

import { SessionGate } from "@/navigation/session-gate";

export default function RootLayout() {
  const areFontsReady = useAppFonts();
  const [apiUrl] = useState(() => readApiUrl(process.env.EXPO_PUBLIC_API_URL, { requireHttps: !__DEV__ }));

  if (!areFontsReady) return null;
  if (apiUrl === null) return <CenteredMessage text={INVALID_API_URL_TEXT} />;
  return (
    <SessionProvider apiUrl={apiUrl} client="web">
      <SessionGate />
    </SessionProvider>
  );
}
