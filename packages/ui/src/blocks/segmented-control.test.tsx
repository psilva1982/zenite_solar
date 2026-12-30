import { fireEvent, render, screen } from "@testing-library/react-native";

import { useIsStill } from "../motion/use-is-still";
import { settle, styleOf } from "../testing/motion";

import { PeriodPicker, type PeriodOption } from "./period-picker";

jest.mock("../motion/use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  jest.useRealTimers();
});

const NAMES = ["Dia", "Mês", "Ano", "Total"];
const WIDTH = 80;
const LIGHT = "rgba(255, 255, 255, 1)";
const MUTED = "rgba(95, 90, 83, 1)";

const picker = (value: PeriodOption) => <PeriodPicker value={value} onChange={jest.fn()} />;

async function measure(width = WIDTH) {
  for (const [index, name] of NAMES.entries()) {
    const layout = { x: 4 + index * width, y: 4, width, height: 44 };
    await fireEvent(screen.getByRole("button", { name }), "layout", { nativeEvent: { layout } });
  }
}

async function setup(value: PeriodOption) {
  await render(picker(value));
  await measure();
  await settle();
}

function marker() {
  const { width, height, transform } = styleOf(screen.getByTestId("marker", { includeHiddenElements: true }));
  const [move] = transform as { translateX: number }[];
  return { x: move?.translateX, width, height };
}
const colorOf = (name: string) => styleOf(screen.getByText(name)).color;

test("before it is measured, the chosen option is painted by itself", async () => {
  await render(picker("month"));

  expect(screen.queryByTestId("marker", { includeHiddenElements: true })).toBeNull();
  expect(colorOf("Mês")).toBe(LIGHT);
  expect(colorOf("Dia")).toBe(MUTED);
});

test("the marker shows up in place, without moving", async () => {
  await render(picker("month"));
  await measure();

  expect(marker()).toEqual({ x: 84, width: WIDTH, height: 44 });
});

test("the marker goes to the new option and stops there", async () => {
  await setup("day");
  await screen.rerender(picker("year"));

  await settle(60);
  expect(marker().x).toBeGreaterThan(4);
  expect(marker().x).toBeLessThan(164);
  await settle();
  expect(marker()).toEqual({ x: 164, width: WIDTH, height: 44 });
});

test("changing one's mind on the way ends on the last choice", async () => {
  await setup("day");
  for (const value of ["total", "month", "year", "month"] as const) {
    await screen.rerender(picker(value));
    await settle(50);
  }
  await settle();

  expect(marker().x).toBe(84);
  expect(NAMES.map(colorOf)).toEqual([MUTED, LIGHT, MUTED, MUTED]);
});

test("another size of the window moves nothing by itself", async () => {
  await setup("year");
  await measure(100);

  expect(marker()).toEqual({ x: 204, width: 100, height: 44 });
});

test("a label only gets the light color when the marker is under it", async () => {
  await setup("day");
  await screen.rerender(picker("total"));

  expect([colorOf("Total"), colorOf("Dia")]).toEqual([MUTED, LIGHT]);
  await settle();
  expect([colorOf("Total"), colorOf("Dia")]).toEqual([LIGHT, MUTED]);
});

test("the swing at the end of a long way is as short as any other, and the labels stay readable", async () => {
  await setup("day");
  await screen.rerender(picker("total"));

  const places: number[] = [];
  const colorsAtTheEnd = new Set<unknown>();
  for (let time = 0; time < 1500; time += 16) {
    await settle(16);
    places.push(marker().x ?? 0);
    if (Math.max(...places) >= 244) colorsAtTheEnd.add(`${colorOf("Total")} ${colorOf("Ano")}`);
  }

  expect(Math.max(...places)).toBeGreaterThan(246);
  expect(Math.max(...places)).toBeLessThanOrEqual(244 + WIDTH * 0.2);
  expect([...colorsAtTheEnd]).toEqual([`${LIGHT} ${MUTED}`]);
});

test("with reduced motion the marker is at once on the new option", async () => {
  jest.mocked(useIsStill).mockReturnValue(true);
  await setup("day");
  await screen.rerender(picker("total"));
  await settle(0);

  expect(marker().x).toBe(244);
});
