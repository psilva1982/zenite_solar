import { Slot } from "expo-router";

import { errorText, useSession } from "@zenite/core";
import { ErrorPanel } from "@zenite/ui";

import { OpeningScreen } from "@/screens/opening-screen";

/** The server says whether there is a session. While it does not, neither the panel nor the login can show up. */
export function SessionGate() {
  const { status, error, retry } = useSession();

  if (status === "loading") return <OpeningScreen isLoading />;
  if (status === "failed" && error) {
    return (
      <OpeningScreen>
        <ErrorPanel text={errorText(error)} onRetry={retry} />
      </OpeningScreen>
    );
  }
  return <Slot />;
}
