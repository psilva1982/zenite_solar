import { router } from "expo-router";
import { useEffect } from "react";

import { useSession } from "@zenite/core";

import { readText } from "@/navigation/read-text";

import { watchNoticeTaps } from "./notice-tap";

/** Names each tap. The identifier of a notice does not serve: nothing guarantees that two of them are different. */
let taps = 0;

/** A tap on a notice opens the history in its period. */
export function useNoticeTap(): void {
  const { status } = useSession();

  useEffect(() => {
    if (status === "loading") return;
    // Without a session the taps are dropped, and the login opens Início as always.
    return watchNoticeTaps(status === "signed_in" ? openPeriod : () => {});
  }, [status]);
}

/** The notice to sign in again has no period, and opens nothing. The history checks whether a period makes sense. */
function openPeriod(data: unknown): void {
  if (typeof data !== "object" || data === null || !("period" in data)) return;
  const { period, date }: { period: unknown; date?: unknown } = data;
  taps += 1;
  // The alerts open over the tabs. From there, navigate alone would open a second copy of all the tabs over them.
  if (router.canDismiss()) router.dismissAll();
  router.navigate({ pathname: "/history", params: { period: readText(period), date: readText(date), notice: String(taps) } });
}
