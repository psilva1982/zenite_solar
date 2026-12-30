import { useGetAlerts, type Alerts } from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { fetchAlerts } from "../repositories/plant-repository";

import { useLiveQuery } from "./use-live-query";

/** Alerts of the current month. */
export function useAlerts() {
  const live = useLiveQuery();
  return useGetAlerts<Alerts, AppError>(undefined, { query: { queryFn: ({ signal }) => fetchAlerts(signal), ...live } });
}
