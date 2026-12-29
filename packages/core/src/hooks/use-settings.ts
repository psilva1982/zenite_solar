import { useGetSettings, type Settings } from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { fetchSettings } from "../repositories/settings-repository";
import { useSession } from "../session/use-session";

export function useSettings() {
  const { status } = useSession();
  return useGetSettings<Settings, AppError>({
    query: { queryFn: ({ signal }) => fetchSettings(signal), enabled: status === "signed_in" },
  });
}
