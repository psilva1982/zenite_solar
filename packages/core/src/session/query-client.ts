import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query";

import { AppError } from "../errors/app-error";

const MINUTE_MS = 60_000;

/** Holds the data of one session. */
export function createQueryClient(onSessionExpired: () => void = () => {}): QueryClient {
  const onError = (error: Error) => {
    if (error instanceof AppError && error.code === "session_expired") onSessionExpired();
  };

  return new QueryClient({
    queryCache: new QueryCache({ onError }),
    mutationCache: new MutationCache({ onError }),
    defaultOptions: {
      queries: {
        staleTime: MINUTE_MS,
        // Keeps the last numbers of a screen that was left, to show them if the server goes down.
        gcTime: 60 * MINUTE_MS,
        // The default waits for the internet, but the server may be in the same house.
        networkMode: "always",
        retry: (failures, error) => failures < 1 && error instanceof AppError && error.code === "server_unreachable",
        retryDelay: 1000,
        refetchIntervalInBackground: false,
        refetchOnWindowFocus: true,
      },
      mutations: { networkMode: "always", retry: false },
    },
  });
}
