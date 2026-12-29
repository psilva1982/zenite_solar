import type { Period } from "@zenite/api-client";

import type { PeriodSelection } from "./period-selection";

/** The latest change of period, for what slides in with it. */
export interface PeriodTurn {
  /** Changes with the period. */
  id: string;
  /** Where the new period comes from. */
  side: "left" | "right";
}

/** From the shortest to the longest, as they are in the control. */
const PERIODS: Period[] = ["day", "month", "year", "total"];

export function sideOf(from: PeriodSelection, to: PeriodSelection): PeriodTurn["side"] {
  const isBefore =
    from.period === to.period
      ? (to.date ?? "") < (from.date ?? "")
      : PERIODS.indexOf(to.period) < PERIODS.indexOf(from.period);
  return isBefore ? "left" : "right";
}

export function idOf({ period, date }: PeriodSelection): string {
  return `${period} ${date ?? ""}`;
}
