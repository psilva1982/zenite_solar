import { userEvent } from "@testing-library/react-native";
import { act, renderRouter, screen } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";
import type { ReactElement } from "react";
import type { RefreshControlProps } from "react-native";

import { installFakeApi, NOW, type FakeApi } from "@zenite/core/testing";

type Replies = Parameters<typeof installFakeApi>[0];

const TOKEN_KEY = "zenite.session";

interface OpenOptions {
  url?: string;
  /** Token in the device. Null opens the login. */
  token?: string | null;
  replies?: Replies;
  now?: Date;
}

let api: FakeApi | undefined;

afterEach(async () => {
  api?.restore();
  api = undefined;
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  jest.clearAllMocks();
});

/** Opens the real routes over a fake network. */
export async function openApp({ url = "/", token = "saved", replies = {}, now = NOW }: OpenOptions = {}): Promise<FakeApi> {
  jest.useFakeTimers({ now });
  api = installFakeApi(replies);
  if (token) await SecureStore.setItemAsync(TOKEN_KEY, token);
  await renderRouter("./src/app", { initialUrl: url });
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
