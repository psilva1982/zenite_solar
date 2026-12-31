import { useEffect, useRef } from "react";

import { useSession } from "@zenite/core";

import { finishForgettingPhone, registerPhone, watchDeviceToken } from "./push-registration";

/** While there is a session, keeps the phone registered to get its notices. */
export function usePushRegistration(): void {
  const { status } = useSession();
  const isSignedIn = status === "signed_in";
  const isOpening = useRef(true);

  useEffect(() => {
    if (!isSignedIn) return;
    void registerPhone();
    return watchDeviceToken();
  }, [isSignedIn]);

  // Only when the app opens: right after leaving, it would fail for the same reason.
  useEffect(() => {
    if (status === "loading" || !isOpening.current) return;
    isOpening.current = false;
    if (status === "signed_out") void finishForgettingPhone();
  }, [status]);
}
