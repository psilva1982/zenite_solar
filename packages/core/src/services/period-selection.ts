import type { Generation, Period } from "@zenite/api-client";

import { readDate } from "../formats/plant-time";

/** What the history shows. The date is "2026-12-29", "2026-12" or "2026", and null for the total. */
export interface PeriodSelection {
  period: Period;
  date: string | null;
}

type DatedPeriod = Exclude<Period, "total">;

const PATTERNS: Record<DatedPeriod, RegExp> = {
  day: /^\d{4}-\d{2}-\d{2}$/,
  month: /^\d{4}-\d{2}$/,
  year: /^\d{4}$/,
};

/** Length of the beginning of a full date that names each period. */
const LENGTHS: Record<DatedPeriod, number> = { day: 10, month: 7, year: 4 };

export function currentSelection(period: Period, today: string): PeriodSelection {
  return { period, date: period === "total" ? null : today.slice(0, LENGTHS[period]) };
}

/** Reads the address of the page. Whatever makes no sense opens the current month. */
export function parseSelection({ period, date }: { period?: string; date?: string }, today: string): PeriodSelection {
  if (period === "total") return currentSelection("total", today);
  if (period !== "day" && period !== "month" && period !== "year") return currentSelection("month", today);
  if (date === undefined) return currentSelection(period, today);

  const isPastOrCurrent = date <= today.slice(0, LENGTHS[period]);
  return PATTERNS[period].test(date) && isRealDate(date) && isPastOrCurrent
    ? { period, date }
    : currentSelection("month", today);
}

export function shiftSelection(selection: PeriodSelection, step: -1 | 1): PeriodSelection {
  const { period, date } = selection;
  if (period === "total" || date === null) return selection;

  const { year, month, day } = readDate(date);
  const shifted = {
    day: Date.UTC(year, month - 1, day + step),
    month: Date.UTC(year, month - 1 + step),
    year: Date.UTC(year + step, 0),
  }[period];
  return { period, date: new Date(shifted).toISOString().slice(0, LENGTHS[period]) };
}

export function canShift(
  selection: PeriodSelection,
  step: -1 | 1,
  { today, firstYear }: { today: string; firstYear: string | null },
): boolean {
  const { period, date } = shiftSelection(selection, step);
  if (period === "total" || date === null) return false;
  if (step === 1) return date <= today.slice(0, LENGTHS[period]);
  return firstYear === null || date.slice(0, 4) >= firstYear;
}

/** Year of the first generation, from the generation of the total period. */
export function findFirstYear({ energy }: Generation): string | null {
  return energy?.items.find(({ energyKwh }) => (energyKwh ?? 0) > 0)?.start.slice(0, 4) ?? null;
}

function isRealDate(date: string): boolean {
  const { year, month, day } = readDate(date);
  const instant = new Date(Date.UTC(year, month - 1, day));
  return instant.toISOString().startsWith(date);
}
