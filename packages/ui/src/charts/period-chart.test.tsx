import { render, screen } from "@testing-library/react-native";

import type { Bar } from "./bar-chart";
import { PeriodChart, type PeriodChartProps } from "./period-chart";

const bar = (id: string, tag = ""): Bar<string> => ({ id, ratio: 1, tone: "normal", tag, description: id, target: id });
const bars = (items: Bar<string>[]): PeriodChartProps<string>["chart"] => ({ kind: "bars", bars: items, ticks: [], legend: [], description: "Barras" });
const show = (chart: PeriodChartProps<string>["chart"]) => render(<PeriodChart chart={chart} height={150} onSelect={jest.fn()} />);

test("bars, with room over them only when some have numbers", async () => {
  await show(bars([bar("a", "610"), bar("b")]));
  expect(screen.getByLabelText("Barras")).toHaveStyle({ height: 150, paddingTop: 24, gap: 6 });
  expect(screen.getByText("610", { includeHiddenElements: true })).toBeOnTheScreen();

  await show(bars(Array.from({ length: 31 }, (_, day) => bar(String(day)))));
  expect(screen.getByLabelText("Barras")).toHaveStyle({ paddingTop: 0, gap: 3 });
});

test("the panel has more room, and rounder bars", async () => {
  await render(<PeriodChart {...{ chart: bars([bar("a")]), height: 230, onSelect: jest.fn() }} size="panel" />);
  expect(screen.getByLabelText("Barras")).toHaveStyle({ gap: 10 });
  expect(screen.getByTestId("bar", { includeHiddenElements: true })).toHaveStyle({ borderTopLeftRadius: 12, borderTopRightRadius: 12 });
});

test("a curve, or nothing", async () => {
  const point = { x: 0, y: 0 };
  await show({ kind: "curve", curve: { segments: [[point]], last: point, ticks: [], description: "Curva", isEmpty: false } });
  expect(screen.getByRole("img", { name: "Curva" })).toBeOnTheScreen();

  await show({ kind: "empty" });
  expect(screen.getByText("Sem dados neste período")).toBeOnTheScreen();
});
