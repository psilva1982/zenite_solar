import { render, screen } from "@testing-library/react-native";

import { useIsStill } from "../motion/use-is-still";
import { settle, styleOf } from "../testing/motion";

import { CurveChart, type CurveChartProps } from "./curve-chart";

jest.mock("../motion/use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  jest.useRealTimers();
});

const curve: CurveChartProps["curve"] = {
  day: "2026-12-29",
  segments: [
    [
      { x: 0, y: 0 },
      { x: 0.25, y: 0.5 },
    ],
    [
      { x: 0.5, y: 1 },
      { x: 0.75, y: 0.8 },
    ],
  ],
  last: { x: 0.75, y: 0.8 },
  ticks: [
    { x: 0, label: "06h" },
    { x: 0.5, label: "12h" },
    { x: 1, label: "18h" },
  ],
  description: "Curva de potência de hoje: 3,42 kW agora",
  isEmpty: false,
};

const hidden = { includeHiddenElements: true };

test("is an image with a description", async () => {
  await render(<CurveChart curve={curve} />);

  expect(screen.getByRole("img", { name: curve.description })).toBeOnTheScreen();
});

test("draws a line and an area for each part, and the last reading", async () => {
  await render(<CurveChart curve={curve} height={140} />);

  const lines = screen.getAllByTestId("curve-line", hidden);
  expect(lines.map((line) => line.props.d)).toEqual(["M0 130L100 70", "M200 10L300 34"]);
  const areas = screen.getAllByTestId("curve-area", hidden);
  expect(areas.map((area) => area.props.d)).toEqual(["M0 130L100 70L100 130L0 130Z", "M200 10L300 34L300 130L200 130Z"]);
  expect(screen.getByTestId("curve-last", hidden)).toHaveProp("cx", 300);
});

test("a single reading is still visible", async () => {
  const single = { ...curve, segments: [[{ x: 0.5, y: 0.5 }]], last: { x: 0.5, y: 0.5 } };
  await render(<CurveChart curve={single} />);

  expect(screen.getByTestId("curve-last", hidden)).toHaveProp("cx", 200);
});

test("without readings, says so", async () => {
  await render(<CurveChart curve={{ ...curve, segments: [], last: null, isEmpty: true }} />);

  expect(screen.getByText("Sem dados neste período")).toBeOnTheScreen();
  expect(screen.queryByRole("img")).toBeNull();
});

/** How much of the line is seen, in pixels, and the size of the last reading. The chart is 400 wide, and 8 more on each side. */
function drawing() {
  const { width } = styleOf(screen.getByTestId("reveal", hidden));
  const [, , grown] = styleOf(screen.getByTestId("curve-end", hidden)).transform as { scale?: number }[];
  return { width, scale: grown?.scale };
}
const WHOLE = { width: 416, scale: 1 };

test("draws from left to right, and the last reading comes at the end", async () => {
  await render(<CurveChart curve={curve} />);
  expect(drawing()).toEqual({ width: 0, scale: 0 });

  // The last reading is at 300, 34 of the chart, and grows from there.
  expect(screen.getByTestId("curve-end", hidden)).toHaveStyle({ transformOrigin: "308px 34px" });

  await settle(500);
  const { width, scale } = drawing();
  expect(width).toBeGreaterThan(100);
  expect(width).toBeLessThan(400);
  expect(scale).toBe(0);

  await settle();
  expect(drawing()).toEqual(WHOLE);
});

test("a new reading of the same day only changes the end, and another day draws again", async () => {
  await render(<CurveChart curve={curve} />);
  await settle();
  const [first = [], second = []] = curve.segments;
  const last = { x: 0.8, y: 0.7 };
  await screen.rerender(<CurveChart curve={{ ...curve, segments: [first, [...second, last]], last }} />);
  expect(drawing()).toEqual(WHOLE);
  expect(screen.getByTestId("curve-last", hidden)).toHaveProp("cx", 320);

  await screen.rerender(<CurveChart curve={{ ...curve, day: "2026-12-28" }} />);
  expect(drawing()).toEqual({ width: 0, scale: 0 });
});

test("while waiting there is only the grid, and nothing is read", async () => {
  await render(<CurveChart curve={curve} isWaiting height={150} />);

  expect(screen.queryByTestId("curve-line", hidden)).toBeNull();
  expect(screen.queryByTestId("curve-last", hidden)).toBeNull();
  expect(screen.queryByRole("img")).toBeNull();
  expect(screen.getByTestId("curve-grid", hidden)).toBeOnTheScreen();
  expect(screen.getByLabelText(curve.description, hidden)).toHaveStyle({ height: 150 });

  await screen.rerender(<CurveChart curve={{ ...curve, segments: [], last: null, isEmpty: true }} isWaiting height={150} />);
  expect(screen.getByTestId("curve-grid", hidden)).toBeOnTheScreen();
  expect(screen.queryByText("Sem dados neste período", hidden)).toBeNull();
});

test("with reduced motion the curve is whole at once", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  await render(<CurveChart curve={curve} />);

  expect(drawing()).toEqual(WHOLE);
});
