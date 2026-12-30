import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { PeriodNavigator } from "../blocks/period-navigator";
import { settle, styleOf } from "../testing/motion";

import { Swap, type Turn } from "./swap";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

function offsetOf(text: string) {
  const [x, y] = styleOf(screen.getByText(text).parent).transform as [{ translateX: number }, { translateY: number }];
  return [x.translateX, y.translateY];
}

const swap = (id: string, turn?: Turn) => (
  <Swap id={id} turn={turn}>
    <Text>{id}</Text>
  </Swap>
);

test("what is there from the start does not move", async () => {
  await render(swap("a", { id: "2026-12", side: "left" }));
  expect(offsetOf("a")).toEqual([0, 0]);
});

test("another period comes from the side of the arrow, and a reading after it from below", async () => {
  await render(swap("a", { id: "2026-12", side: "left" }));

  await screen.rerender(swap("b", { id: "2026-11", side: "left" }));
  expect(offsetOf("b")).toEqual([-34, 0]);
  await screen.rerender(swap("c", { id: "2026-12", side: "right" }));
  expect(offsetOf("c")).toEqual([34, 0]);
  await screen.rerender(swap("d", { id: "2026-12", side: "right" }));
  expect(offsetOf("d")).toEqual([0, 34]);

  await settle();
  expect(offsetOf("d")).toEqual([0, 0]);
});

test("a period with the same text does not move, nor gives its side to the next reading", async () => {
  await render(swap("a", { id: "2026-12", side: "left" }));
  await screen.rerender(swap("a", { id: "2026-11", side: "left" }));
  expect(offsetOf("a")).toEqual([0, 0]);

  await screen.rerender(swap("b", { id: "2026-11", side: "left" }));
  expect(offsetOf("b")).toEqual([0, 34]);
});

describe("while the text is on its way", () => {
  const waiting = (turn: Turn) => (
    <Swap id="" turn={turn} placeholder={<Text>espera</Text>}>
      <Text>nada</Text>
    </Swap>
  );

  test("it still comes from the side of its own arrow", async () => {
    await render(swap("a", { id: "2026-12", side: "left" }));
    await screen.rerender(waiting({ id: "2026-11", side: "left" }));
    expect(screen.queryByText("nada")).toBeNull();

    await screen.rerender(swap("b", { id: "2026-11", side: "left" }));
    expect(offsetOf("b")).toEqual([-34, 0]);
  });

  test("going back before it arrives brings the text before from the side of the last arrow", async () => {
    await render(swap("a", { id: "2026-09", side: "left" }));
    await screen.rerender(swap("b", { id: "2026-10", side: "right" }));
    await settle();

    await screen.rerender(waiting({ id: "2026-11", side: "right" }));
    await screen.rerender(swap("b", { id: "2026-10", side: "left" }));
    expect(offsetOf("b")).toEqual([-34, 0]);

    await settle();
    await screen.rerender(swap("c", { id: "2026-10", side: "left" }));
    expect(offsetOf("c")).toEqual([0, 34]);
  });

  test("the first one of all comes from below", async () => {
    await render(waiting({ id: "2026-12", side: "right" }));
    await screen.rerender(swap("a", { id: "2026-12", side: "right" }));
    expect(offsetOf("a")).toEqual([0, 34]);
  });
});

test("the title of the period slides, and its region for the screen reader stays", async () => {
  const navigator = (title: string, range: string | null, turn: Turn) => (
    <PeriodNavigator
      title={title}
      range={range}
      turn={turn}
      previousLabel="Mês anterior"
      nextLabel="Próximo mês"
      canGoBack
      canGoForward
      onShift={jest.fn()}
    />
  );
  await render(navigator("Dezembro", "1 a 29 dez", { id: "2026-12", side: "left" }));
  const region = screen.getByText("Dezembro").parent?.parent;
  expect(region).toHaveProp("aria-live", "polite");

  await screen.rerender(navigator("Novembro", null, { id: "2026-11", side: "left" }));
  expect(offsetOf("Novembro")).toEqual([-34, 0]);
  expect(screen.getByText("Novembro").parent?.parent).toBe(region);

  await settle();
  await screen.rerender(navigator("Novembro", "1 a 30 nov", { id: "2026-11", side: "left" }));
  expect(offsetOf("1 a 30 nov")).toEqual([0, 0]);
});
