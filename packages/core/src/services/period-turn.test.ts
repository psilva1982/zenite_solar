import type { Period } from "@zenite/api-client";

import type { PeriodSelection } from "./period-selection";
import { idOf, sideOf } from "./period-turn";

const of = (period: Period, date: string | null): PeriodSelection => ({ period, date });

test.each<[string, PeriodSelection, PeriodSelection, "left" | "right"]>([
  ["the month before", of("month", "2026-12"), of("month", "2026-11"), "left"],
  ["the month after", of("month", "2026-11"), of("month", "2026-12"), "right"],
  ["the year before, in another month", of("month", "2027-01"), of("month", "2026-12"), "left"],
  ["a day of the month", of("month", "2026-12"), of("day", "2026-12-14"), "left"],
  ["the whole time", of("month", "2026-12"), of("total", null), "right"],
  ["the year of the month", of("month", "2026-12"), of("year", "2026"), "right"],
  ["a year of the total", of("total", null), of("year", "2025"), "left"],
])("%s comes from its side", (_, from, to, side) => {
  expect(sideOf(from, to)).toBe(side);
});

test("each period has its own name", () => {
  const ids = [of("total", null), of("year", "2026"), of("month", "2026-12"), of("month", "2026-11")].map(idOf);

  expect(new Set(ids).size).toBe(4);
  expect(idOf(of("month", "2026-12"))).toBe(idOf(of("month", "2026-12")));
});
