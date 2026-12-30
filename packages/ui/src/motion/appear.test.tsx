import { render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { LiveText } from "../blocks/live-text";
import { settle, styleOf } from "../testing/motion";

import { Appear } from "./appear";
import { useIsStill } from "./use-is-still";

jest.mock("./use-is-still", () => ({ useIsStill: jest.fn(() => false) }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.mocked(useIsStill).mockReturnValue(false);
  jest.useRealTimers();
});

const place = () => styleOf(screen.getByTestId("box"));
const at = (translateX: number, translateY: number, scale: number) => [{ translateX }, { translateY }, { scale }];
const box = (props = {}) => (
  <Appear testID="box" from={{ x: -10, y: 40, scale: 0.8 }} {...props}>
    <Text>Oi</Text>
  </Appear>
);

test("starts away and transparent, goes a little past its place, and stops there", async () => {
  await render(box());
  expect(place()).toMatchObject({ opacity: 0, transform: at(-10, 40, 0.8) });

  const heights: number[] = [];
  for (let time = 0; time < 1000; time += 16) {
    await settle(16);
    heights.push((place().transform as { translateY: number }[])[1]?.translateY ?? 0);
  }
  expect(Math.min(...heights)).toBeLessThan(-1);
  expect(place()).toMatchObject({ opacity: 1, transform: at(0, 0, 1) });
});

test("waits for its turn in a sequence", async () => {
  await render(box({ delay: 200 }));
  await settle(180);
  expect(place()).toMatchObject({ opacity: 0, transform: at(-10, 40, 0.8) });
  await settle();
  expect(place()).toMatchObject({ opacity: 1 });
});

test("moves only once, whatever changes later", async () => {
  await render(box());
  await settle();
  await screen.rerender(box({ delay: 300, from: { y: 90 } }));
  await settle(16);

  expect(place()).toMatchObject({ opacity: 1, transform: at(0, 0, 1) });
});

test.each([
  ["nothing asked it to move", false, false],
  ["the person asked for less motion", true, true],
])("is in place at once when %s", async (_name, isStill, isMoving) => {
  jest.mocked(useIsStill).mockReturnValue(isStill);
  await render(box({ isMoving }));

  expect(place()).toMatchObject({ opacity: 1, transform: at(0, 0, 1) });
});

test("a message rises 8 px, inside the region that was already there", async () => {
  await render(<LiveText text={null} tone="ok" />);
  const region = screen.root;
  await screen.rerender(<LiveText text="Salvo." tone="ok" />);

  expect(screen.root).toBe(region);
  expect(region).toHaveProp("aria-live", "polite");
  const message = screen.getByText("Salvo.").parent;
  expect(styleOf(message)).toMatchObject({ transform: at(0, 8, 1) });
  await settle();
  expect(styleOf(message)).toMatchObject({ opacity: 1, transform: at(0, 0, 1) });
});
