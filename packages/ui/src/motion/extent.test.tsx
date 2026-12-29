import { render, screen } from "@testing-library/react-native";

import { settle, styleOf } from "../testing/motion";

import { Extent } from "./extent";
import { useIsStill } from "./use-is-still";

jest.mock("./use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  jest.useRealTimers();
});

const bar = (ratio: number, growsAfter?: number) => (
  <Extent testID="bar" axis="height" ratio={ratio} growsAfter={growsAfter} style={{ minHeight: 2 }} />
);
const height = () => parseFloat(String(styleOf(screen.getByTestId("bar")).height));

test("without a growth it starts in place, and then moves to each new size", async () => {
  await render(bar(0.5));
  expect(height()).toBe(50);

  await screen.rerender(bar(1));
  expect(height()).toBe(50);
  await settle(100);
  expect(height()).toBeGreaterThan(50);
  await settle();
  expect(height()).toBe(100);
});

test("grows from nothing after its turn", async () => {
  await render(bar(0.5, 200));
  await settle(180);
  expect(height()).toBe(0);
  await settle();
  expect(height()).toBe(50);
});

test("a new size before the turn does not wait for it", async () => {
  await render(bar(0.5, 400));
  await screen.rerender(bar(0.8, 0));
  await settle(100);
  expect(height()).toBeGreaterThan(0);
  await settle();
  expect(height()).toBe(80);
});

test("a long way ends with a short swing, for the bar not to reach what is over the chart", async () => {
  await render(bar(1, 0));
  const heights: number[] = [];
  for (let time = 0; time < 1500; time += 16) {
    await settle(16);
    heights.push(height());
  }
  expect(Math.max(...heights)).toBeGreaterThan(102);
  expect(Math.max(...heights)).toBeLessThanOrEqual(108);
});

test("the spring never gives a negative size", async () => {
  await render(bar(1));
  await screen.rerender(bar(0));

  const heights: number[] = [];
  for (let time = 0; time < 1500; time += 16) {
    await settle(16);
    heights.push(height());
  }
  expect(Math.min(...heights)).toBe(0);
  expect(height()).toBe(0);
});

test("with reduced motion it has its size at once", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  await render(bar(0.5, 200));
  expect(height()).toBe(50);
  await screen.rerender(bar(1));
  await settle(0);
  expect(height()).toBe(100);
});
