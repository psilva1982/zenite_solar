import { createContext } from "react";

import type { SessionState } from "./session-controller";

export interface SessionContextValue extends Omit<SessionState, "queryClient"> {
  signIn(email: string, password: string): Promise<void>;
  /** Rejects on the web when the server does not answer, because only it can delete the cookie. */
  signOut(): Promise<void>;
  /** Asks again whether there is a session, after a failure. */
  retry(): void;
}

export const SessionContext = createContext<SessionContextValue | null>(null);
