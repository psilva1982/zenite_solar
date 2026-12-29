import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  getGetGenerationQueryKey,
  getGetOverviewQueryKey,
  getGetSettingsQueryKey,
  type Settings,
  type UpdateSettings,
} from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { fetchSettings, saveSettings } from "../repositories/settings-repository";

/**
 * Saves only what changed. The API wants every setting, so the rest comes from the ones already saved. One change waits
 * for the other, so that two of them at once do not undo each other.
 */
export function useUpdateSettings() {
  const queryClient = useQueryClient();

  return useMutation<Settings, AppError, Partial<UpdateSettings>>({
    scope: { id: "settings" },
    mutationFn: async (changes) => {
      const saved = queryClient.getQueryData<Settings>(getGetSettingsQueryKey()) ?? (await fetchSettings());
      const { tariffPerKwh, refreshIntervalMinutes } = saved;
      return saveSettings({ tariffPerKwh, refreshIntervalMinutes, ...changes });
    },
    onSuccess: (settings) => {
      queryClient.setQueryData(getGetSettingsQueryKey(), settings);
      // Both have savings, which depend on the tariff.
      const [overviewRoute] = getGetOverviewQueryKey();
      const [generationRoute] = getGetGenerationQueryKey();
      void queryClient.invalidateQueries({ queryKey: [overviewRoute] });
      void queryClient.invalidateQueries({ queryKey: [generationRoute] });
    },
  });
}
