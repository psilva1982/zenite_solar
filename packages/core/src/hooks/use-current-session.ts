import { useGetCurrentSession, type Session } from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { fetchCurrentSession } from "../repositories/session-repository";
import { useSession } from "../session/use-session";

/** Whose session it is, and until when. */
export function useCurrentSession() {
  const { status } = useSession();
  return useGetCurrentSession<Session, AppError>({
    query: { queryFn: ({ signal }) => fetchCurrentSession(signal), enabled: status === "signed_in" },
  });
}
