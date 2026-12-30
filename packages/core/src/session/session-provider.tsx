/** @jsxImportSource react */
// The apps compile this file too, and their JSX comes from NativeWind, which this package does not have.

import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useMemo, useState, useSyncExternalStore, type PropsWithChildren } from "react";

import { SessionContext } from "./session-context";
import { createSessionController, type SessionOptions } from "./session-controller";

export type SessionProviderProps = PropsWithChildren<SessionOptions>;

/** The options are read once, when the app starts. */
export function SessionProvider({ apiUrl, client, tokenStore, onSignOut, children }: SessionProviderProps) {
  const [controller] = useState(() => createSessionController({ apiUrl, client, tokenStore, onSignOut }));
  const { status, error, endedMessage, queryClient } = useSyncExternalStore(
    controller.subscribe,
    controller.getState,
    controller.getState,
  );

  useEffect(() => {
    void controller.open();
  }, [controller]);

  const value = useMemo(
    () => ({
      status,
      error,
      endedMessage,
      signIn: controller.signIn,
      signOut: controller.signOut,
      retry: () => void controller.open(),
    }),
    [status, error, endedMessage, controller],
  );

  return (
    <SessionContext value={value}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </SessionContext>
  );
}
