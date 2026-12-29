import { describeSelection, type PeriodLabel } from "../services/period-label";
import { canShift, currentSelection, findFirstYear } from "../services/period-selection";

import { useGeneration } from "./use-generation";
import { useGenerationView, type GenerationViewState } from "./use-generation-view";
import type { PeriodNavigation } from "./use-period-navigation";
import { usePlantToday } from "./use-plant-today";
import { useSettings } from "./use-settings";

export interface History extends GenerationViewState {
  heading: PeriodLabel;
  canGoBack: boolean;
  canGoForward: boolean;
}

export function useHistory({ selection, settled }: Pick<PeriodNavigation, "selection" | "settled">): History {
  const today = usePlantToday();
  const { data: settings } = useSettings();
  const total = useGeneration(currentSelection("total", today));
  const generation = useGenerationView({ selection, settled, tariffPerKwh: settings?.tariffPerKwh ?? null });

  const limits = { today, firstYear: total.data ? findFirstYear(total.data) : null };
  return {
    ...generation,
    heading: describeSelection(selection, limits),
    canGoBack: canShift(selection, -1, limits),
    canGoForward: canShift(selection, 1, limits),
  };
}
