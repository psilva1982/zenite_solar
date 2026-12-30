import { useEffect } from "react";

import { useSession } from "@zenite/core";

import { registerPhone, watchDeviceToken } from "./push-registration";

/** While there is a session, keeps the phone registered to get its notices. */
export function usePushRegistration(): void {
  const { status } = useSession();
  const isSignedIn = status === "signed_in";

  useEffect(() => {
    if (!isSignedIn) return;
    void registerPhone();
    return watchDeviceToken();
  }, [isSignedIn]);
}
