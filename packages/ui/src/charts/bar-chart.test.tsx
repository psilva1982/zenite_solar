import { render, screen, userEvent } from "@testing-library/react-native";

import { useIsStill } from "../motion/use-is-still";
import { settle, styleOf } from "../testing/motion";

import { BarChart, type Bar } from "./bar-chart";

jest.mock("../motion/use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  jest.useRealTimers();
});

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });
const heights = () =>
  screen.getAllByTestId("bar", { includeHiddenElements: true }).map((bar) => parseFloat(String(styleOf(bar).height)));

const bars: Bar<string>[] = [
  { id: "a", ratio: 1, tone: "best", tag: "610", description: "janeiro: 610 kWh", target: "2026-01" },
  { id: "b", ratio: 0, tone: "normal", tag: "0", description: "fevereiro: 0,0 kWh", target: "2026-02" },
  { id: "c", ratio: null, tone: "normal", tag: "", description: "março: sem dados", target: null },
  { id: "d", ratio: 0.5, tone: "current", tag: "512", description: "abril: 512 kWh", target: "2026-04" },
];
const props = {
  bars,
  ticks: [
    { index: 0, label: "jan" },
    { index: 3, label: "abr" },
  ],
  legend: [
    { tone: "best" as const, label: "Melhor mês" },
    { tone: "current" as const, label: "Este mês" },
  ],
  description: "Barras de geração mensal em 2026",
  height: 150,
  gap: 3,
  radius: 4,
};

test("each bar with data is a button that opens its period", async () => {
  const onSelect = jest.fn();
  await render(<BarChart {...props} onSelect={onSelect} />);

  expect(screen.getByLabelText("Barras de geração mensal em 2026")).toBeOnTheScreen();
  await user().press(screen.getByRole("button", { name: "abril: 512 kWh" }));

  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledWith("2026-04");
  expect(screen.getAllByRole("button")).toHaveLength(3);
});

test("no data is an empty place, and zero is a thin line", async () => {
  await render(<BarChart {...props} onSelect={jest.fn()} />);
  await settle();

  expect(screen.getByLabelText("março: sem dados")).toBeOnTheScreen();
  expect(screen.getAllByTestId("bar")).toHaveLength(3);
  expect(screen.getAllByTestId("bar").map(styleOf)).toEqual([
    expect.objectContaining({ height: "100%", minHeight: 2 }),
    expect.objectContaining({ height: "0%", minHeight: 2 }),
    expect.objectContaining({ height: "50%", minHeight: 2 }),
  ]);
});

test("labels, legend and numbers over the bars", async () => {
  await render(<BarChart {...props} onSelect={jest.fn()} />);
  for (const text of ["jan", "abr", "Melhor mês", "Este mês"]) {
    expect(screen.getByText(text, { includeHiddenElements: true })).toBeOnTheScreen();
  }
  expect(screen.queryByText("610")).toBeNull();

  await screen.rerender(<BarChart {...props} showTags onSelect={jest.fn()} />);
  expect(screen.getByText("610")).toBeOnTheScreen();
});

test("the room for the numbers is the same over every bar, so that heights can be compared", async () => {
  await render(<BarChart {...props} showTags onSelect={jest.fn()} />);
  expect(screen.getByLabelText(props.description)).toHaveStyle({ paddingTop: 24 });

  await screen.rerender(<BarChart {...props} onSelect={jest.fn()} />);
  expect(screen.getByLabelText(props.description)).toHaveStyle({ paddingTop: 0 });
});

test("the bars grow from the line, one after the other", async () => {
  await render(<BarChart {...props} onSelect={jest.fn()} />);
  expect(heights()).toEqual([0, 0, 0]);

  await settle(100);
  const [first = 0, , last = 0] = heights();
  expect(first / 100).toBeGreaterThan(last / 50);
  await settle();
  expect(heights()).toEqual([100, 0, 50]);
});

describe("from one period to another", () => {
  const next: Bar<string>[] = [
    { id: "e", ratio: 0.2, tone: "normal", tag: "", description: "maio: 100 kWh", target: "2026-05" },
    { id: "f", ratio: 0, tone: "normal", tag: "", description: "junho: 0,0 kWh", target: "2026-06" },
    { id: "g", ratio: 0.6, tone: "normal", tag: "", description: "julho: 300 kWh", target: "2026-07" },
    { id: "h", ratio: 0.9, tone: "normal", tag: "", description: "agosto: 450 kWh", target: "2026-08" },
  ];

  async function setup() {
    await render(<BarChart {...props} onSelect={jest.fn()} />);
    await settle();
  }

  test("each bar starts from the old height, and a new one from nothing", async () => {
    await setup();
    await screen.rerender(<BarChart {...props} bars={next} onSelect={jest.fn()} />);
    expect(heights()).toEqual([100, 0, 0, 50]);

    await settle(60);
    expect(heights()[2]).toBeGreaterThan(0);
    await settle();
    expect(heights()).toEqual([20, 0, 60, 90]);
  });

  test("a new reading moves only the bar that changed", async () => {
    await setup();
    const updated = bars.map((bar) => (bar.id === "d" ? { ...bar, ratio: 0.7 } : { ...bar }));
    await screen.rerender(<BarChart {...props} bars={updated} onSelect={jest.fn()} />);

    await settle(100);
    const [first, second, last] = heights();
    expect([first, second]).toEqual([100, 0]);
    expect(last).toBeGreaterThan(50);
  });

  test("while waiting, the bars go down, do not answer and are not read, and the labels only keep their place", async () => {
    const onSelect = jest.fn();
    await render(<BarChart {...props} showTags onSelect={onSelect} />);
    await settle();
    const button = screen.getByRole("button", { name: "abril: 512 kWh" });
    await screen.rerender(<BarChart {...props} showTags isWaiting onSelect={onSelect} />);

    expect(screen.queryByRole("button")).toBeNull();
    for (const text of ["Melhor mês", "Este mês"]) {
      expect(screen.queryByText(text)).toBeNull();
      expect(screen.getByText(text, { includeHiddenElements: true })).toBeOnTheScreen();
    }
    expect(screen.queryByText("610", { includeHiddenElements: true })).toBeNull();
    await user().press(button);
    expect(onSelect).not.toHaveBeenCalled();

    await settle();
    expect(heights()).toEqual([0, 0, 0]);
  });

  test("coming back halfway ends at the right height", async () => {
    await setup();
    await screen.rerender(<BarChart {...props} isWaiting onSelect={jest.fn()} />);
    await settle(100);
    expect(heights()[0]).toBeLessThan(100);
    await screen.rerender(<BarChart {...props} onSelect={jest.fn()} />);
    await settle();

    expect(heights()).toEqual([100, 0, 50]);
  });
});

test("a pressed bar shrinks towards the line, and does not leave it", async () => {
  await render(<BarChart {...props} onSelect={jest.fn()} />);

  expect(screen.getAllByTestId("touch-face")[0]).toHaveStyle({ transformOrigin: "bottom" });
});

test("with reduced motion the bars are at their height at once", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  await render(<BarChart {...props} onSelect={jest.fn()} />);

  expect(heights()).toEqual([100, 0, 50]);
});
