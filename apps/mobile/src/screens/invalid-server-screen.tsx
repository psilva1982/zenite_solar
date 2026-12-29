import { SplashScreen } from "expo-router";
import { useEffect } from "react";

import { INVALID_API_URL_TEXT } from "@zenite/core";
import { CenteredMessage } from "@zenite/ui";

/** The app was built with a wrong address, and nothing in the device can fix that. */
export function InvalidServerScreen() {
  useEffect(() => SplashScreen.hide(), []);
  return <CenteredMessage text={INVALID_API_URL_TEXT} />;
}
