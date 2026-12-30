import { use } from "react";

import { SessionContext, type SessionContextValue } from "./session-context";

export function useSession(): SessionContextValue {
  const session = use(SessionContext);
  if (!session) throw new Error("useSession needs a SessionProvider");
  return session;
}
