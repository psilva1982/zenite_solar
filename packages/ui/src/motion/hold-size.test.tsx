import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";

import { HoldSize } from "./hold-size";

const hidden = { includeHiddenElements: true };
const box = (isHeld: boolean, isAnnounced = false) => (
  <HoldSize isHeld={isHeld} isAnnounced={isAnnounced}>
    <Text>512 kWh</Text>
  </HoldSize>
);
const layout = (height: number) =>
  fireEvent(screen.getByTestId("hold-size", hidden), "layout", { nativeEvent: { layout: { width: 300, height } } });
const heightOf = () => (screen.getByTestId("hold-size", hidden).props.style as { height?: number } | undefined)?.height;

test("keeps the height while held, and lets it go after", async () => {
  await render(box(false));
  await layout(310);
  expect(heightOf()).toBeUndefined();

  await screen.rerender(box(true));
  expect(heightOf()).toBe(310);
  await layout(120);
  expect(heightOf()).toBe(310);

  await screen.rerender(box(false));
  expect(heightOf()).toBeUndefined();
  await layout(200);
  await screen.rerender(box(true));
  expect(heightOf()).toBe(200);
});

test("what is held is not read nor pressed", async () => {
  await render(box(true));
  expect(screen.queryByText("512 kWh")).toBeNull();
  expect(screen.getByTestId("hold-size-content", hidden)).toHaveStyle({ pointerEvents: "none" });

  await screen.rerender(box(false));
  expect(screen.getByText("512 kWh")).toBeOnTheScreen();
  expect(screen.getByTestId("hold-size-content")).toHaveStyle({ pointerEvents: "auto" });
});

test("only the one that announces says that it is loading", async () => {
  await render(box(true));
  expect(screen.queryByLabelText("Carregando")).toBeNull();

  await screen.rerender(box(true, true));
  expect(screen.getByLabelText("Carregando")).toBeBusy();
  expect(screen.getByLabelText("Carregando")).toHaveProp("role", "progressbar");

  await screen.rerender(box(false, true));
  expect(screen.queryByLabelText("Carregando")).toBeNull();
});
