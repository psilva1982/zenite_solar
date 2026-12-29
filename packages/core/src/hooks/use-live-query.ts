import { useSession } from "../session/use-session";

import { useSettings } from "./use-settings";

const MINUTE_MS = 60_000;
const DEFAULT_INTERVAL_MINUTES = 5;

/** Options of the data that changes by itself: it is read again at the interval of the settings, while on the screen. */
export function useLiveQuery(): { enabled: boolean; refetchInterval: number } {
  const { status } = useSession();
  const { data } = useSettings();

  return {
    enabled: status === "signed_in",
    refetchInterval: (data?.refreshIntervalMinutes ?? DEFAULT_INTERVAL_MINUTES) * MINUTE_MS,
  };
}
