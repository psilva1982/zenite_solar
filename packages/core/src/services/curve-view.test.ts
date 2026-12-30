import { buildCurve, buildSamples, NOW, plantInstant } from "../testing/fixtures";

import { buildCurveView } from "./curve-view";

const live = { now: NOW, interrupted: false };

test("the axis goes from 6h to 18h, with a mark every 3 hours", () => {
  const view = buildCurveView(buildCurve(), live);

  expect(view.ticks).toEqual([
    { x: 0, label: "06h" },
    { x: 0.25, label: "09h" },
    { x: 0.5, label: "12h" },
    { x: 0.75, label: "15h" },
    { x: 1, label: "18h" },
  ]);
  expect(view.segments).toHaveLength(1);
  expect(view.segments[0]?.[0]).toEqual({ x: 0, y: expect.closeTo(0, 5) });
  expect(view.isEmpty).toBe(false);
});

test("the last reading is where the line ends", () => {
  const view = buildCurveView(buildCurve(), live);

  expect(view.last?.x).toBeCloseTo((13 + 50 / 60 - 6) / 12, 5);
  expect(view.last?.y).toBeCloseTo(3.42 / (4.1 * 1.15), 5);
});

test("a reading out of the axis extends it by whole hours", () => {
  const view = buildCurveView(buildCurve({ samples: buildSamples(5 * 60 + 20, 18 * 60 + 30) }), live);

  expect(view.ticks.map(({ label }) => label)).toEqual(["06h", "09h", "12h", "15h", "18h"]);
  expect(view.ticks[0]?.x).toBeCloseTo(1 / 14, 5);
  expect(view.segments[0]?.[0]?.x).toBeCloseTo(20 / 60 / 14, 5);
});

test("a silent collector interrupts the line instead of joining the points", () => {
  const samples = [...buildSamples(6 * 60, 9 * 60), ...buildSamples(12 * 60, 13 * 60)];

  const view = buildCurveView(buildCurve({ samples }), live);

  expect(view.segments).toHaveLength(2);
  expect(view.segments[0]?.at(-1)?.x).toBeCloseTo(0.25, 5);
  expect(view.segments[1]?.[0]?.x).toBeCloseTo(0.5, 5);
});

test("readings up to 30 minutes apart stay together", () => {
  const samples = [600, 630, 661].map((minutes) => ({ at: plantInstant(minutes), powerKw: 2 }));

  expect(buildCurveView(buildCurve({ samples }), live).segments.map((segment) => segment.length)).toEqual([2, 1]);
});

test("a weak day does not fill the chart", () => {
  const samples = [{ at: plantInstant(600), powerKw: 0.1 }];

  expect(buildCurveView(buildCurve({ samples, peak: samples[0] ?? null }), live).last?.y).toBeCloseTo(0.1, 5);
});

test("no readings", () => {
  expect(buildCurveView(buildCurve({ samples: [], peak: null }), live)).toMatchObject({
    isEmpty: true,
    segments: [],
    last: null,
    description: "Curva de potência sem dados",
  });
});

test("the day of the curve is the one of the plant, wherever the device is", () => {
  const samples = buildSamples(22 * 60, 23 * 60 + 30, "2026-12-28");

  expect(buildCurveView(buildCurve({ samples }), live).day).toBe("2026-12-28");
  expect(buildCurveView(buildCurve({ samples: [], peak: null }), live).day).toBe("");
});

test("describes the curve for a screen reader", () => {
  expect(buildCurveView(buildCurve(), live).description).toBe(
    "Curva de potência de hoje: pico de 4,10 kW às 12:05, 3,42 kW agora",
  );
  expect(buildCurveView(buildCurve({ samples: buildSamples(360, 720) }), { ...live, interrupted: true }).description).toBe(
    "Curva de potência de hoje interrompida às 12:00, com 4,00 kW na última leitura",
  );
});

test("the curve of another day is not of today, nor of now", () => {
  const samples = buildSamples(360, 1080, "2026-12-14");
  const peak = { at: "2026-12-14T12:05:00-03:00", powerKw: 4.1 };

  expect(buildCurveView(buildCurve({ samples, peak }), live).description).toBe(
    "Curva de potência de 14 dez: pico de 4,10 kW às 12:05",
  );
});
