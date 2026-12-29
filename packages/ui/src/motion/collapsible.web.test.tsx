import { act, render, screen } from "@testing-library/react";
import { Text } from "react-native";

import { Collapsible } from "./collapsible";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test("the keyboard does not reach what is leaving", () => {
  const box = (isOpen: boolean) => (
    <Collapsible isOpen={isOpen} gap={20}>
      {isOpen && <Text>Sem conexão.</Text>}
    </Collapsible>
  );
  const { rerender } = render(box(true));
  expect(screen.getByTestId("collapsible").hasAttribute("inert")).toBe(false);

  rerender(box(false));
  expect(screen.getByTestId("collapsible").hasAttribute("inert")).toBe(true);
  expect(screen.getByTestId("collapsible").getAttribute("aria-hidden")).toBe("true");

  act(() => jest.advanceTimersByTime(300));
  expect(screen.queryByTestId("collapsible")).toBeNull();
});
