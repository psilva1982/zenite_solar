import { render, screen, userEvent } from "@testing-library/react-native";
import { Text } from "react-native";

import { settle, styleOf } from "../testing/motion";

import { Touch } from "./touch";
import { useIsStill } from "./use-is-still";

jest.mock("./use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  jest.useRealTimers();
});

const button = () => screen.getByRole("button", { name: "Abrir" });
const scale = () => (styleOf(screen.getByTestId("touch-face")).transform as { scale: number }[])[0]?.scale;
const opacity = () => styleOf(screen.getByTestId("touch-face")).opacity;

/** Holds the button for a second, and says how the face is by then. */
async function hold<T>(read: () => T, props = {}): Promise<T | undefined> {
  let held: T | undefined;
  await render(
    <Touch role="button" aria-label="Abrir" delayLongPress={900} onLongPress={() => (held = read())} {...props}>
      <Text>Abrir</Text>
    </Touch>,
  );
  await user().longPress(button(), { duration: 1000 });
  return held;
}

const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

test("the face shrinks while pressed and comes back, and the area of the press stays", async () => {
  expect(await hold(scale)).toBeCloseTo(0.9, 3);
  expect(styleOf(button())).not.toHaveProperty("transform");

  await settle();
  expect(scale()).toBe(1);
});

test("something wide shrinks less", async () => {
  expect(await hold(scale, { isWide: true })).toBeCloseTo(0.97, 3);
});

test("with reduced motion the face keeps its size", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  expect(await hold(scale)).toBe(1);
});

test.each([false, true])("the face fades while pressed, with reduced motion too (%p)", async (isStill) => {
  jest.mocked(useIsStill).mockReturnValue(isStill);
  expect(await hold(opacity)).toBeCloseTo(0.8, 3);

  await settle();
  expect(opacity()).toBe(1);
});

test("a press and its own handlers still work", async () => {
  const handlers = { onPress: jest.fn(), onPressIn: jest.fn(), onPressOut: jest.fn() };
  await render(
    <Touch role="button" aria-label="Abrir" {...handlers}>
      <Text>Abrir</Text>
    </Touch>,
  );
  await user().press(button());

  for (const handler of Object.values(handlers)) expect(handler).toHaveBeenCalledTimes(1);
});
