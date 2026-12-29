import { render, screen } from "@testing-library/react-native";

import { CurveChart, type CurveChartProps } from "./curve-chart";

const curve: CurveChartProps["curve"] = {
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
