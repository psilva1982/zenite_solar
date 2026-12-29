import type { AppError } from "../errors/app-error";
import { isTooOld } from "../services/answer-age";
import { buildAccountView, type AccountView } from "../services/settings-view";

import { useCurrentSession } from "./use-current-session";
import { useNow } from "./use-now";
import { useOverview } from "./use-overview";

export function useAccount(): AccountView {
  const session = useCurrentSession();
  // The session is read once. The overview is read all the time, and notices first that the server went away.
  const overview = useOverview();
  const now = useNow();
  return buildAccountView({ session: session.data ?? null, isServerReachable: isReachable([session, overview], now), now });
}

interface Attempt {
  dataUpdatedAt: number;
  errorUpdatedAt: number;
  error: AppError | null;
}

/** What the latest answer says. Null without a recent one. */
function isReachable(attempts: Attempt[], now: Date): boolean | null {
  const endOf = ({ dataUpdatedAt, errorUpdatedAt }: Attempt) => Math.max(dataUpdatedAt, errorUpdatedAt);
  const latest = attempts.reduce((one, other) => (endOf(other) > endOf(one) ? other : one));
  return isTooOld(endOf(latest), now) ? null : latest.error?.code !== "server_unreachable";
}
