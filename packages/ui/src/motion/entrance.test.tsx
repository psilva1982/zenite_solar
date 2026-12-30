import { render, screen, userEvent } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Pressable, Text } from "react-native";

import { settle, styleOf } from "../testing/motion";

import { Entrance } from "./entrance";
import { EntranceGroup } from "./entrance-group";
import { useIsStill } from "./use-is-still";

jest.mock("./use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  jest.useRealTimers();
});

const placeOf = (text: string) => styleOf(screen.getByText(text).parent);
const heightOf = (text: string) => (placeOf(text).transform as { translateY: number }[])[1]?.translateY;
const AT_REST = { opacity: 1, transform: [{ translateX: 0 }, { translateY: 0 }, { scale: 1 }] };
const card = (name: string, order: number) => (
  <Entrance key={name} name={name} order={order}>
    <Text>{name}</Text>
  </Entrance>
);

test("the cards enter one after the other, and the last starts by 0,45 s", async () => {
  await render(<EntranceGroup kind="opening">{[card("a", 0), card("b", 1), card("c", 9)]}</EntranceGroup>);
  expect(placeOf("a")).toMatchObject({ opacity: 0, transform: [{ translateX: 0 }, { translateY: 46 }, { scale: 0.88 }] });

  await settle(130);
  expect(heightOf("a")).toBeLessThan(46);
  expect(heightOf("b")).toBeLessThan(46);
  expect(heightOf("a")).toBeLessThan(heightOf("b") ?? 0);
  expect(heightOf("c")).toBe(46);

  await settle(360);
  expect(heightOf("c")).toBeLessThan(46);
  await settle();
  for (const name of ["a", "b", "c"]) expect(placeOf(name)).toMatchObject(AT_REST);
});

test.each([
  ["below", 36],
  ["above", -36],
] as const)("a page comes from %s", async (from, height) => {
  await render(
    <EntranceGroup kind="page" from={from}>
      {card("a", 0)}
    </EntranceGroup>,
  );
  expect(placeOf("a")).toMatchObject({ transform: [{ translateX: 0 }, { translateY: height }, { scale: 1 }] });
});

test("a name enters only once, even if it leaves and comes back", async () => {
  const page = (children: ReactNode) => <EntranceGroup kind="page">{children}</EntranceGroup>;
  await render(page(card("a", 0)));
  await settle();
  await screen.rerender(page(null));
  await screen.rerender(page([card("a", 0), card("b", 1)]));

  expect(placeOf("a")).toMatchObject(AT_REST);
  expect(heightOf("b")).toBe(36);
});

test("what is entering already answers to the press", async () => {
  const onPress = jest.fn();
  await render(
    <EntranceGroup kind="opening">
      <Entrance name="a" order={3}>
        <Pressable role="button" onPress={onPress}>
          <Text>Abrir</Text>
        </Pressable>
      </Entrance>
    </EntranceGroup>,
  );
  await userEvent.setup({ advanceTimers: jest.advanceTimersByTime }).press(screen.getByRole("button"));

  expect(onPress).toHaveBeenCalledTimes(1);
});

test("with reduced motion everything is in place at once", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  await render(<EntranceGroup kind="opening">{card("a", 5)}</EntranceGroup>);
  expect(placeOf("a")).toMatchObject(AT_REST);
});

test("out of a group nothing moves", async () => {
  await render(card("a", 0));
  expect(placeOf("a")).toMatchObject(AT_REST);
});
