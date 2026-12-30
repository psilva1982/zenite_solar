import { useGetGeneration, type Generation } from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { plantToday } from "../formats/plant-time";
import { fetchGeneration } from "../repositories/plant-repository";
import { currentSelection, type PeriodSelection } from "../services/period-selection";

import { useLiveQuery } from "./use-live-query";

interface GenerationOptions {
  /** Shows what is in memory, and never asks for anything. */
  isReadOnly?: boolean;
}

/** Generation of a period. The past does not change, so only the current period is read again by itself. */
export function useGeneration(selection: PeriodSelection, { isReadOnly = false }: GenerationOptions = {}) {
  const { enabled, refetchInterval } = useLiveQuery();
  const { period, date } = selection;

  return useGetGeneration<Generation, AppError>(
    { period, ...(date !== null && { date }) },
    {
      query: {
        queryFn: ({ signal }) => fetchGeneration(selection, signal),
        enabled: enabled && !isReadOnly,
        refetchInterval: ({ state }) => (isCurrent(selection, state.data) ? refetchInterval : false),
      },
    },
  );
}

/** Without data, nobody knows the time zone of the plant, and trying again does no harm. */
function isCurrent({ period, date }: PeriodSelection, generation: Generation | undefined): boolean {
  const reference = generation?.totalFreshness.fetchedAt;
  return !reference || date === currentSelection(period, plantToday(new Date(), reference)).date;
}
