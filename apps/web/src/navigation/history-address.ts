import { router, useLocalSearchParams } from "expo-router";

import { parseSelection, usePeriodNavigation, type PeriodNavigation, type PeriodSelection } from "@zenite/core";

export function openHistory({ period, date }: PeriodSelection): void {
  router.push({ pathname: "/history", params: date === null ? { period } : { period, date } });
}

/** The address of the page keeps the period. A choice is a new visit, and the arrows change the current one. */
export function useHistoryAddress(today: string): PeriodNavigation {
  const params = useLocalSearchParams();

  return usePeriodNavigation({
    selection: parseSelection({ period: readOnce(params.period), date: readOnce(params.date) }, today),
    onOpen: openHistory,
    onMove: ({ period, date }) => router.setParams({ period, date: date ?? undefined }),
  });
}

/** A repeated parameter comes as a list, and means nothing here. */
function readOnce(value: string | string[] | undefined): string | undefined {
  return typeof value === "string" ? value : undefined;
}
