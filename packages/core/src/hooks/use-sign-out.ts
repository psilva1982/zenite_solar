import { useState } from "react";

import { errorText, toAppError, type AppError } from "../errors/app-error";
import { useSession } from "../session/use-session";

export interface SignOut {
  leave(): Promise<void>;
  isLeaving: boolean;
  /** Why the person is still in. Only the server can delete the cookie of the web app. */
  errorText: string | null;
}

export function useSignOut(): SignOut {
  const { signOut } = useSession();
  const [isLeaving, setIsLeaving] = useState(false);
  const [failure, setFailure] = useState<AppError | null>(null);

  return {
    isLeaving,
    errorText: failure && describeFailure(failure),
    async leave() {
      setIsLeaving(true);
      setFailure(null);
      try {
        await signOut();
      } catch (reason) {
        setFailure(toAppError(reason));
      } finally {
        setIsLeaving(false);
      }
    },
  };
}

function describeFailure(error: AppError): string {
  const reason = error.code === "server_unreachable" ? "O servidor não respondeu." : errorText(error);
  return `Não consegui sair. ${reason}`;
}
