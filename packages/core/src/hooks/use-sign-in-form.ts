import { useState } from "react";

import { errorText, toAppError } from "../errors/app-error";
import { useSession } from "../session/use-session";

export interface SignInForm {
  /** What went wrong, or why the last session ended. */
  errorText: string | null;
  submit(email: string, password: string): Promise<void>;
}

export function useSignInForm(): SignInForm {
  const { signIn, endedMessage } = useSession();
  const [failure, setFailure] = useState<string | null>(null);

  return {
    errorText: failure ?? endedMessage,
    async submit(email, password) {
      setFailure(null);
      try {
        await signIn(email, password);
      } catch (reason) {
        setFailure(errorText(toAppError(reason)));
      }
    },
  };
}
