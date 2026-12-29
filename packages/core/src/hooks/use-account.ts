import type { AppError } from "../errors/app-error";
import { buildAccountView, type AccountView } from "../services/settings-view";

import { useCurrentSession } from "./use-current-session";
import { useNow } from "./use-now";

export function useAccount(): AccountView {
  const { data, error } = useCurrentSession();
  const now = useNow();
  return buildAccountView({ session: data ?? null, isServerReachable: isReachable(data !== undefined, error), now });
}

/** Null before the first answer. */
function isReachable(hasData: boolean, error: AppError | null): boolean | null {
  if (error) return error.code !== "server_unreachable";
  return hasData ? true : null;
}
