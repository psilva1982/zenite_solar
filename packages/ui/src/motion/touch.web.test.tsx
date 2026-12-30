import { act, fireEvent, render, screen } from "@testing-library/react";
import { Text } from "react-native";

import { Touch } from "./touch";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("a click on the edge counts, because only the face shrinks under the pointer", () => {
  const onPress = jest.fn();
  render(
    <Touch role="button" onPress={onPress}>
      <Text>Abrir</Text>
    </Touch>,
  );
  const button = screen.getByRole("button");

  fireEvent.mouseDown(button, { button: 0 });
  act(() => jest.advanceTimersByTime(200));

  expect(button.style.transform).toBe("");
  expect(screen.getByTestId("touch-face").style.transform).toMatch(/^scale\(0\.\d+\)$/);

  fireEvent.mouseUp(button, { button: 0 });
  fireEvent.click(button);
  expect(onPress).toHaveBeenCalledTimes(1);
});
