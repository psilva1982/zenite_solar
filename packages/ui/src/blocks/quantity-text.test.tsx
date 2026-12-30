import { render, screen } from "@testing-library/react-native";

import { useIsStill } from "../motion/use-is-still";
import { settle, styleOf } from "../testing/motion";

import { QuantityText } from "./quantity-text";

jest.mock("../motion/use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  jest.useRealTimers();
});

const power = (value: string, caption?: string) => <QuantityText quantity={{ value, unit: "kW" }} size="hero" caption={caption} />;
const heightOf = (text: string) =>
  (styleOf(screen.getByText(text).parent).transform as { translateY: number }[])[1]?.translateY;

test("a new reading comes from below, and the old one is gone at once", async () => {
  await render(power("3,42"));
  expect(heightOf("3,42 kW")).toBe(0);

  await screen.rerender(power("3,57"));
  expect(screen.queryByText("3,42 kW")).toBeNull();
  expect(heightOf("3,57 kW")).toBe(34);
  await settle();
  expect(heightOf("3,57 kW")).toBe(0);
});

test("the same value does not move", async () => {
  await render(power("3,42"));
  const number = screen.getByText("3,42 kW");
  await screen.rerender(power("3,42"));

  expect(screen.getByText("3,42 kW")).toBe(number);
  expect(heightOf("3,42 kW")).toBe(0);
});

test("with reduced motion the new value is in place at once", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  await render(power("3,42", "no dia"));
  await screen.rerender(power("3,57", "no dia"));

  expect(heightOf("3,57 kW no dia")).toBe(0);
});

test("while waiting there is no number, and the new one comes from the side of its period", async () => {
  const november = { id: "month 2026-11", side: "left" } as const;
  const total = (value: string, turn: { id: string; side: "left" | "right" }, isWaiting = false) => (
    <QuantityText quantity={{ value, unit: "kWh" }} size="total" caption="no mês" turn={turn} isWaiting={isWaiting} />
  );
  await render(total("512", { id: "month 2026-12", side: "right" }));

  await screen.rerender(total("", november, true));
  expect(screen.queryByText(/kWh/)).toBeNull();
  expect(screen.getByTestId("quantity-waiting")).toBeOnTheScreen();

  await screen.rerender(total("560", november));
  const [across, down] = styleOf(screen.getByText("560 kWh no mês").parent).transform as { translateX?: number; translateY?: number }[];
  expect([across?.translateX, down?.translateY]).toEqual([-34, 0]);
  expect(screen.queryByTestId("quantity-waiting")).toBeNull();
});
