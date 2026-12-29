import type { AppError } from "../errors/app-error";
import { buildAlertsView, type AlertsView } from "../services/alerts-view";
import { isKept } from "../services/answer-age";

import { useAlerts } from "./use-alerts";
import { useInverter } from "./use-inverter";
import type { PlantSituation } from "./use-plant-situation";

export interface AlertsState {
  /** Null while something is still missing, or without the situation of the plant. */
  view: AlertsView | null;
  /** Why there is no list. The state of the equipment is still in the view. */
  error: AppError | null;
  isLoading: boolean;
}

export function useAlertsView({ situation, now, isLoading }: Pick<PlantSituation, "situation" | "now" | "isLoading">): AlertsState {
  const alerts = useAlerts();
  const inverter = useInverter();
  const isWaiting = isLoading || (situation !== null && (alerts.isPending || inverter.isPending));

  if (isWaiting || !situation) return { view: null, error: null, isLoading: isWaiting };
  return {
    view: buildAlertsView({ alerts: alerts.data ?? null, inverter: inverter.data ?? null, situation, isKept: isKept(alerts, now), now }),
    error: alerts.data ? null : alerts.error,
    isLoading: false,
  };
}
