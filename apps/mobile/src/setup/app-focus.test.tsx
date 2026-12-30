import { focusManager } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react-native";
import { AppState, type AppStateStatus } from "react-native";

import { useAppFocus } from "./use-app-focus";

test("the data is read again only with the app on the screen", async () => {
  const listeners = new Set<(status: AppStateStatus) => void>();
  jest.spyOn(AppState, "addEventListener").mockImplementation((_, listener) => {
    listeners.add(listener as (status: AppStateStatus) => void);
    return { remove: () => listeners.delete(listener as (status: AppStateStatus) => void) } as never;
  });
  const { unmount } = await renderHook(() => useAppFocus());
  const change = (status: AppStateStatus) => act(async () => listeners.forEach((listener) => listener(status)));

  await change("background");
  expect(focusManager.isFocused()).toBe(false);
  await change("active");
  expect(focusManager.isFocused()).toBe(true);

  await unmount();
  expect(listeners.size).toBe(0);
});
