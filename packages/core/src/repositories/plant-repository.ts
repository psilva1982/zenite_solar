import { getAlerts, getGeneration, getInverter, getOverview, type Alerts, type Generation, type Inverter, type Overview } from "@zenite/api-client";
import { GetAlertsResponse, GetGenerationResponse, GetInverterResponse, GetOverviewResponse } from "@zenite/api-client/schemas";

import type { PeriodSelection } from "../services/period-selection";

import { callApi } from "./call-api";

export function fetchOverview(signal?: AbortSignal): Promise<Overview> {
  return callApi(() => getOverview(undefined, signal), GetOverviewResponse);
}

export function fetchGeneration({ period, date }: PeriodSelection, signal?: AbortSignal): Promise<Generation> {
  return callApi(() => getGeneration({ period, ...(date !== null && { date }) }, undefined, signal), GetGenerationResponse);
}

export function fetchInverter(signal?: AbortSignal): Promise<Inverter> {
  return callApi(() => getInverter(undefined, signal), GetInverterResponse);
}

/** Alerts of the current month. */
export function fetchAlerts(signal?: AbortSignal): Promise<Alerts> {
  return callApi(() => getAlerts(undefined, undefined, signal), GetAlertsResponse);
}
