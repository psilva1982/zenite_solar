import type { AppError } from "../errors/app-error";
import { isKept } from "../services/answer-age";
import { buildInverterView, type InverterView } from "../services/inverter-view";

import { useInverter } from "./use-inverter";
import type { PlantSituation } from "./use-plant-situation";

export interface InverterState {
  /** Null while something is still missing, or without the situation of the plant. */
  view: InverterView | null;
  /** Why there are no measurements. */
  error: AppError | null;
  isLoading: boolean;
}

export function useInverterView({ overview, situation, now, isLoading }: Omit<PlantSituation, "error" | "retry">): InverterState {
  const { data: inverter, error, dataUpdatedAt } = useInverter();

  if (!inverter) return { view: null, error, isLoading: isLoading || (situation !== null && !error) };
  if (!overview || !situation) return { view: null, error: null, isLoading };
  return {
    view: buildInverterView({ inverter, overview, situation, isKept: isKept({ dataUpdatedAt, error }, now), now }),
    error: null,
    isLoading: false,
  };
}
