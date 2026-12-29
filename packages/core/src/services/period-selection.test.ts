import type { Period } from "@zenite/api-client";

import { buildGeneration } from "../testing/fixtures";

import {
  canShift,
  currentSelection,
  findFirstYear,
  parseSelection,
  shiftSelection,
  type PeriodSelection,
} from "./period-selection";

const today = "2026-12-29";
const of = (period: Period, date: string | null): PeriodSelection => ({ period, date });

test("the current period", () => {
  expect(currentSelection("day", today)).toEqual(of("day", "2026-12-29"));
  expect(currentSelection("month", today)).toEqual(of("month", "2026-12"));
  expect(currentSelection("year", today)).toEqual(of("year", "2026"));
  expect(currentSelection("total", today)).toEqual(of("total", null));
});

test.each<[PeriodSelection, -1 | 1, string]>([
  [of("day", "2028-03-01"), -1, "2028-02-29"],
  [of("day", "2026-12-31"), 1, "2027-01-01"],
  [of("month", "2026-01"), -1, "2025-12"],
  [of("month", "2025-12"), 1, "2026-01"],
  [of("year", "2026"), -1, "2025"],
])("shift %j by %i", (selection, step, date) => {
  expect(shiftSelection(selection, step)).toEqual({ ...selection, date });
});

test("the total has nowhere to go", () => {
  expect(shiftSelection(of("total", null), -1)).toEqual(of("total", null));
  expect(canShift(of("total", null), -1, { today, firstYear: null })).toBe(false);
});

test.each<[PeriodSelection, -1 | 1, string | null, boolean]>([
  [of("day", "2026-12-29"), 1, "2024", false],
  [of("day", "2026-12-28"), 1, "2024", true],
  [of("month", "2026-12"), 1, "2024", false],
  [of("month", "2026-11"), 1, "2024", true],
  [of("year", "2026"), 1, "2024", false],
  [of("day", "2024-01-01"), -1, "2024", false],
  [of("month", "2024-01"), -1, "2024", false],
  [of("month", "2024-02"), -1, "2024", true],
  [of("year", "2024"), -1, "2024", false],
  [of("year", "2024"), -1, null, true],
])("can shift %j by %i, first year %p: %p", (selection, step, firstYear, expected) => {
  expect(canShift(selection, step, { today, firstYear })).toBe(expected);
});

test("the first year is the first one with energy", () => {
  const total = buildGeneration("total");
  expect(findFirstYear(total)).toBe("2024");

  const items = [
    { start: "2022-01-01", energyKwh: null },
    { start: "2023-01-01", energyKwh: 0 },
    ...(total.energy?.items ?? []),
  ];
  expect(findFirstYear({ ...total, energy: { items, freshness: total.totalFreshness } })).toBe("2024");
  expect(findFirstYear({ ...total, energy: null })).toBeNull();
});

test.each([
  [{ period: "day", date: "2026-12-14" }, of("day", "2026-12-14")],
  [{ period: "month", date: "2025-03" }, of("month", "2025-03")],
  [{ period: "year", date: "2025" }, of("year", "2025")],
  [{ period: "year" }, of("year", "2026")],
  [{ period: "total" }, of("total", null)],
  [{ period: "total", date: "2025" }, of("total", null)],
])("reads the address %j", (params, expected) => {
  expect(parseSelection(params, today)).toEqual(expected);
});

test.each([
  {},
  { period: "week" },
  { date: "2025-03" },
  { period: "month", date: "2026-13" },
  { period: "month", date: "2027-01" },
  { period: "month", date: "2026-12-14" },
  { period: "day", date: "2026-02-30" },
  { period: "day", date: "2026-12-30" },
  { period: "year", date: "20" },
])("an address that makes no sense opens the current month: %j", (params) => {
  expect(parseSelection(params, today)).toEqual(of("month", "2026-12"));
});
