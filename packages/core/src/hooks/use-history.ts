import type { AppError } from "../errors/app-error";
import { isKept } from "../services/answer-age";
import { buildGenerationView, type GenerationView } from "../services/generation-view";
import { describeSelection, type PeriodLabel } from "../services/period-label";
import { canShift, currentSelection, findFirstYear, type PeriodSelection } from "../services/period-selection";

import { useGeneration } from "./use-generation";
import { useNow } from "./use-now";
import type { PeriodNavigation } from "./use-period-navigation";
import { usePlantToday } from "./use-plant-today";
import { useSettings } from "./use-settings";

export interface History {
  heading: PeriodLabel;
  canGoBack: boolean;
  canGoForward: boolean;
  /** Null until the data of the chosen period arrives. The one of another period never takes its place. */
  view: GenerationView | null;
  /** Only without a view. */
  error: AppError | null;
  isLoading: boolean;
}

export function useHistory({ selection, settled }: Pick<PeriodNavigation, "selection" | "settled">): History {
  const now = useNow();
  const today = usePlantToday();
  const { data: settings } = useSettings();
  const total = useGeneration(currentSelection("total", today));
  const { data, error, dataUpdatedAt } = useGeneration(settled);

  const isSettled = isSame(selection, settled);
  const firstYear = total.data ? findFirstYear(total.data) : null;
  const limits = { today, firstYear };
  const view =
    isSettled && data
      ? buildGenerationView({
          generation: data,
          selection,
          tariffPerKwh: settings?.tariffPerKwh ?? null,
          isKept: isKept({ dataUpdatedAt, error }, now),
          now,
        })
      : null;

  return {
    heading: describeSelection(selection, limits),
    canGoBack: canShift(selection, -1, limits),
    canGoForward: canShift(selection, 1, limits),
    view,
    error: isSettled && !view ? error : null,
    isLoading: !view && !(isSettled && error),
  };
}

function isSame(one: PeriodSelection, other: PeriodSelection): boolean {
  return one.period === other.period && one.date === other.date;
}
