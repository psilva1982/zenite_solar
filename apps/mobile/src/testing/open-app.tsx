import { userEvent } from "@testing-library/react-native";
import { act, getMockContext, renderRouter, screen } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";
import type { ReactElement } from "react";
import type { RefreshControlProps } from "react-native";

import { installFakeApi, NOW, type FakeApi } from "@zenite/core/testing";

import { resetPhone } from "./fake-phone";

type Replies = Parameters<typeof installFakeApi>[0];

const KEYS = {
  token: "zenite.session",
  noticesAnswered: "zenite.notices-answered",
  noticesToStop: "zenite.notices-to-stop",
};
const ROUTES = "./src/app";

interface OpenOptions {
  url?: string;
  /** Token in the device. Null opens the login. */
  token?: string | null;
  replies?: Replies;
  now?: Date;
}

/**
 * Without the cache of Jest, as in GitHub Actions, loading the routes compiles the whole app. It is done here, when
 * the test file is imported, because inside a test or a hook it would count towards the time limit.
 */
const routes = getMockContext(ROUTES);
routes.keys().forEach((route) => routes(route));

let api: FakeApi | undefined;

afterEach(async () => {
  api?.restore();
  api = undefined;
  for (const key of Object.values(KEYS)) await SecureStore.deleteItemAsync(key);
  resetPhone();
  jest.clearAllMocks();
});

/** Opens the real routes over a fake network. */
export async function openApp({ url = "/", token = "saved", replies = {}, now = NOW }: OpenOptions = {}): Promise<FakeApi> {
  jest.useFakeTimers({ now });
  api?.restore();
  api = installFakeApi(replies);
  if (token) await SecureStore.setItemAsync(KEYS.token, token);
  await renderRouter(ROUTES, { initialUrl: url });
  await pass(0);
  return api;
}

export async function pass(ms: number): Promise<void> {
  await act(() => jest.advanceTimersByTimeAsync(ms));
}

export async function press(name: string | RegExp, role: "button" | "link" = "button"): Promise<void> {
  await userEvent.press(screen.getByRole(role, { name }));
  await pass(0);
}

export async function pullDown(): Promise<void> {
  const { refreshControl } = screen.getByTestId("screen").props as { refreshControl: ReactElement<RefreshControlProps> };
  await act(async () => refreshControl.props.onRefresh?.());
  await pass(0);
}
