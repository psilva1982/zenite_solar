import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { BarChart } from "./bar-chart";
import { CurveChart } from "./curve-chart";

test("the browser gets an image with a description", () => {
  const curve = {
    day: "2026-12-29",
    segments: [[{ x: 0, y: 0 }, { x: 1, y: 1 }]],
    last: { x: 1, y: 1 },
    ticks: [{ x: 0, label: "06h" }],
    description: "Curva de potência de hoje",
    isEmpty: false,
  };
  const { container } = render(<CurveChart curve={curve} />);

  expect(screen.getByRole("img", { name: "Curva de potência de hoje" })).toBeTruthy();
  expect(container.querySelectorAll("svg path").length).toBeGreaterThan(0);
});

test("the keyboard opens a bar", async () => {
  const onSelect = jest.fn();
  const bar = { id: "a", ratio: 1, tone: "best" as const, tag: "", description: "14 dez: 23,8 kWh", target: "2026-12-14" };
  render(<BarChart bars={[bar]} ticks={[]} legend={[]} description="Barras" height={150} gap={3} radius={4} onSelect={onSelect} />);

  await userEvent.tab();
  await userEvent.keyboard("{Enter}");

  expect(document.activeElement).toBe(screen.getByRole("button", { name: "14 dez: 23,8 kWh" }));
  expect(onSelect).toHaveBeenCalledWith("2026-12-14");
});
