import { useMutation, useQueryClient } from "@tanstack/react-query";

import {
  getGetGenerationQueryKey,
  getGetOverviewQueryKey,
  getGetSettingsQueryKey,
  type Settings,
  type UpdateSettings,
} from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { saveSettings } from "../repositories/settings-repository";

export function useUpdateSettings() {
  const queryClient = useQueryClient();

  return useMutation<Settings, AppError, UpdateSettings>({
    mutationFn: saveSettings,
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
