import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ExpoRoot } from "expo-router";
import { getMockContext } from "expo-router/build/testing-library/mock-config.js";

import { installFakeApi, NOW, type FakeApi } from "@zenite/core/testing";

interface OpenOptions {
  url?: string;
  replies?: Parameters<typeof installFakeApi>[0];
  now?: Date;
  /** Of the window, in pixels. */
  width?: number;
}

/** Enough for an answer of the fake network to reach the screen. */
const ROUND_MS = 10;

/**
 * Without the cache of Jest, as in GitHub Actions, loading the routes compiles the whole app. It is done here, when
 * the test file is imported, because inside a test or a hook it would count towards the time limit.
 */
const routes = getMockContext("./src/app");
routes.keys().forEach((route) => routes(route));

let api: FakeApi | undefined;

afterEach(() => {
  api?.restore();
  api = undefined;
  jest.useRealTimers();
});

/** Opens the real routes in the address bar, over a fake network. */
export async function openPanel({ url = "/", replies = {}, now = NOW, width = 1440 }: OpenOptions = {}): Promise<FakeApi> {
  // Without this, Expo Router loads each route in its own bundle.
  process.env.EXPO_ROUTER_IMPORT_MODE = "sync";
  jest.useFakeTimers({ now });
  api = installFakeApi(replies);
  resizeTo(width);
  window.history.pushState(null, "", url);
  render(<ExpoRoot context={routes} location={new URL(window.location.href)} />);
  // The session comes first, then the plant, and then what only shows up with the plant.
  for (let round = 0; round < 3; round++) await pass(ROUND_MS);
  return api;
}

export async function pass(ms: number): Promise<void> {
  await act(() => jest.advanceTimersByTimeAsync(ms));
}

/** jsdom has no layout, so the width that React Native reads is set by hand, wherever it looks for it. */
export function resizeTo(width: number): void {
  const { visualViewport } = window;
  Object.defineProperty(document.documentElement, "clientWidth", { value: width, configurable: true });
  if (visualViewport) Object.defineProperty(visualViewport, "width", { value: width, configurable: true });
  act(() => {
    for (const target of [visualViewport, window]) target?.dispatchEvent(new Event("resize"));
  });
}

export async function press(name: string | RegExp, role: "button" | "link" = "button"): Promise<void> {
  await user().click(screen.getByRole(role, { name }));
  await pass(ROUND_MS);
}

/** The buttons of the browser. */
export async function goBack(): Promise<void> {
  act(() => window.history.back());
  await pass(50);
}

export const user = () => userEvent.setup({ advanceTimers: jest.advanceTimersByTime });

export const address = () => window.location.pathname + window.location.search;

/** Text of a card, found by its name. */
export const section = (name: string | RegExp) => within(screen.getByRole("region", { name }));

/** Finds a text by the whole of it, as in "3,42 kW", whose unit is another element inside the number. */
export const whole =
  (text: string) =>
  (_: string, element: Element | null): boolean =>
    element?.textContent === text && !Array.from(element.children).some((child) => child.textContent === text);

/** Each row of a table, with the cells side by side. */
export const rowsOf = (name: string) =>
  within(screen.getByRole("table", { name }))
    .getAllByRole("row")
    .map((row) => Array.from(row.children, (cell) => cell.textContent).join(" | "));
