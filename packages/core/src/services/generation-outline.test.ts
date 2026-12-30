import type { Period } from "@zenite/api-client";

import { buildGeneration, NOW } from "../testing/fixtures";

import { outlineOf } from "./generation-outline";
import { buildGenerationView, type BarChartView, type GenerationView } from "./generation-view";
import { currentSelection } from "./period-selection";

const viewOf = (period: Period) =>
  buildGenerationView({
    generation: buildGeneration(period),
    selection: currentSelection(period, "2026-12-29"),
    tariffPerKwh: 0.95,
    isKept: true,
    now: NOW,
  });
const barsOf = ({ chart }: GenerationView) => (chart as BarChartView).bars;

/** Every text of the view. The kind and the tone are names for the code, and nobody reads them. */
function textsOf(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (typeof value !== "object" || value === null) return [];
  return Object.entries(value).flatMap(([key, item]) => (key === "kind" || key === "tone" ? [] : textsOf(item)));
}

test.each<Period>(["day", "month", "year", "total"])("the outline of the %s has nothing written, and opens nothing", (period) => {
  const outline = outlineOf(viewOf(period));

  expect(textsOf(viewOf(period)).filter(Boolean).length).toBeGreaterThan(10);
  expect(textsOf(outline).filter(Boolean)).toEqual([]);
  expect(outline).toMatchObject({ staleNote: null, counterNote: null });
  expect(JSON.stringify(outline)).not.toContain("2026");
});

test("the outline keeps the shape of the bars, of the summary and of the table", () => {
  const view = viewOf("month");
  const outline = outlineOf(view);

  expect(barsOf(outline).map(({ ratio }) => ratio)).toEqual([...Array<number>(29).fill(0), null, null]);
  expect(barsOf(outline).every(({ target }) => target === null)).toBe(true);
  expect(outline.summary.rows.map(({ panelOnly, accent }) => [panelOnly, accent])).toEqual(
    view.summary.rows.map(({ panelOnly, accent }) => [panelOnly, accent]),
  );
  expect(outline.table?.rows).toHaveLength(29);
  expect(outline.table?.rows[0]).toEqual({ label: "", cells: ["", "", ""], target: null });
  expect(outline.table?.columns).toHaveLength(4);
});

test("the outline of the curve is only the room of it", () => {
  expect(outlineOf(viewOf("day")).chart).toEqual({
    kind: "curve",
    curve: { day: "", segments: [], last: null, ticks: [], description: "", isEmpty: true },
  });
});

test("the outline of a period without data has no chart and no table either", () => {
  const generation = buildGeneration("month", { energy: null, best: null, worst: null, totalKwh: null });
  const view = buildGenerationView({
    generation,
    selection: { period: "month", date: "2026-12" },
    tariffPerKwh: null,
    isKept: false,
    now: NOW,
  });

  expect(outlineOf(view)).toMatchObject({ chart: { kind: "empty" }, table: null });
});
