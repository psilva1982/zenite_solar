import type { QueryClient } from "@tanstack/react-query";

import { configureHttpClient, getGetCurrentSessionQueryKey } from "@zenite/api-client";

import { AppError, errorText, toAppError } from "../errors/app-error";
import { closeSession, fetchCurrentSession, openSession } from "../repositories/session-repository";

import { createQueryClient } from "./query-client";
import type { TokenStore } from "./token-store";

export interface SessionOptions {
  apiUrl: string;
  client: "web" | "mobile";
  /** Required on mobile. */
  tokenStore?: TokenStore;
  /**
   * What the mobile app does when the person leaves, and not when the session ends by itself. It has the same time limit
   * as the server, and a failure does not stop the exit. The web app does not use it.
   */
  onSignOut?: () => Promise<void>;
}

export interface SessionState {
  /** "failed" when the web app could not ask the server whether there is a session. */
  status: "loading" | "signed_in" | "signed_out" | "failed";
  error: AppError | null;
  /** Why the login is on the screen, when the session ended by itself. */
  endedMessage: string | null;
  /** Data of this session. Another session gets another one. */
  queryClient: QueryClient;
}

export interface SessionController {
  getState(): SessionState;
  subscribe(listener: () => void): () => void;
  open(): Promise<void>;
  signIn(email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
}

/** How long leaving waits for a server, or a phone, that does not answer. */
const SIGN_OUT_WAIT_MS = 5000;

export function createSessionController({ apiUrl, client, tokenStore, onSignOut }: SessionOptions): SessionController {
  const listeners = new Set<() => void>();
  let token: string | null = null;
  let state: SessionState = { status: "loading", error: null, endedMessage: null, queryClient: buildQueryClient() };

  configureHttpClient({ baseUrl: apiUrl, withCredentials: client === "web", getToken: () => token });

  function setState(changes: Partial<SessionState>): void {
    state = { ...state, ...changes };
    for (const listener of listeners) listener();
  }

  /** Several calls may find out at once that the session ended. The first one replaces the client, and the others are ignored. */
  function buildQueryClient(): QueryClient {
    const queryClient = createQueryClient(() => {
      if (state.status === "signed_in" && state.queryClient === queryClient) void end(errorText(new AppError("session_expired")));
    });
    return queryClient;
  }

  async function end(endedMessage: string | null): Promise<void> {
    const { queryClient } = state;
    token = null;
    setState({ status: "signed_out", error: null, endedMessage, queryClient: buildQueryClient() });
    queryClient.clear();
    await forgetToken();
  }

  /** A token that stays in the device is useless: the API already closed the session, or the next login replaces it. */
  async function forgetToken(): Promise<void> {
    await tokenStore?.clear().catch(() => {});
  }

  async function openMobile(): Promise<void> {
    try {
      token = (await tokenStore?.read()) ?? null;
    } catch {
      // The key of the device changed, as after restoring a backup.
      await forgetToken();
    }
    setState({ status: token ? "signed_in" : "signed_out" });
  }

  async function openWeb(): Promise<void> {
    try {
      await state.queryClient.fetchQuery({
        queryKey: getGetCurrentSessionQueryKey(),
        queryFn: ({ signal }) => fetchCurrentSession(signal),
      });
      setState({ status: "signed_in" });
    } catch (reason) {
      const error = toAppError(reason);
      setState(error.code === "session_expired" ? { status: "signed_out" } : { status: "failed", error });
    }
  }

  return {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    async open() {
      setState({ status: "loading", error: null });
      await (client === "mobile" ? openMobile() : openWeb());
    },
    async signIn(email, password) {
      const session = await openSession({ email, password, client });
      token = session.token;
      // Without the token in the device, the session lasts until the app closes.
      if (token) await tokenStore?.save(token).catch(() => {});
      setState({ status: "signed_in", error: null, endedMessage: null });
    },
    async signOut() {
      if (client === "mobile") {
        // In an async function, what the app throws becomes a rejection too.
        const tellApp = async () => onSignOut?.();
        await waitAtMost(Promise.allSettled([closeSession(), tellApp()]), SIGN_OUT_WAIT_MS);
      } else {
        await closeSession().catch(ignoreEndedSession);
      }
      await end(null);
    },
  };
}

function ignoreEndedSession(error: unknown): void {
  if (!(error instanceof AppError && error.code === "session_expired")) throw error;
}

/** Waits for the promise to settle, whatever its result, but not forever. */
async function waitAtMost(promise: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise((resolve) => {
    timer = setTimeout(resolve, ms);
  });
  await Promise.race([promise.catch(() => {}), timeout]);
  clearTimeout(timer);
}
