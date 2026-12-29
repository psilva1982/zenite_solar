import type { Overview } from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { describeSituation, type Situation } from "../services/situation";

import { useNow } from "./use-now";
import { useOverview } from "./use-overview";

export interface PlantSituation {
  overview: Overview | undefined;
  situation: Situation | null;
  /** Only without an overview. With one, the failure is in the situation. */
  error: AppError | null;
  isLoading: boolean;
  now: Date;
  retry(): void;
}

/** The overview and what it says about the plant. Every screen shows the notice of the situation. */
export function usePlantSituation(): PlantSituation {
  const { data: overview, error, dataUpdatedAt, refetch } = useOverview();
  const now = useNow();

  return {
    overview,
    situation: overview ? describeSituation({ overview, error, answeredAt: dataUpdatedAt, now }) : null,
    error: overview ? null : error,
    isLoading: !overview && !error,
    now,
    retry: () => void refetch(),
  };
}
