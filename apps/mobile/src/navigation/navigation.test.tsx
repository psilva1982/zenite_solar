import { fireEvent, userEvent } from "@testing-library/react-native";
import { screen, testRouter } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";

import { openApp, pass, press } from "@/testing/open-app";

const API_URL = process.env.EXPO_PUBLIC_API_URL;

afterEach(() => {
  process.env.EXPO_PUBLIC_API_URL = API_URL;
  Object.assign(globalThis, { __DEV__: true });
});

async function fillLogin() {
  await userEvent.type(screen.getByLabelText("E-mail"), "me@example.com");
  await userEvent.type(screen.getByLabelText("Senha"), "secret");
  await press("Entrar");
}

test("without a session, only the login opens", async () => {
  const api = await openApp({ url: "/history", token: null });

  expect(screen).toHavePathname("/sign-in");
  expect(screen.getByLabelText("Senha")).toBeOnTheScreen();
  expect(api.calls).toHaveLength(0);
});

test("the login opens the home screen and keeps the token in the device", async () => {
  const api = await openApp({ token: null });

  await fillLogin();

  expect(screen).toHavePathname("/");
  expect(screen.getByText("Minha usina")).toBeOnTheScreen();
  expect(api.calls[0]).toMatchObject({
    operation: "createSession",
    body: { email: "me@example.com", password: "secret", client: "mobile" },
  });
  expect(await SecureStore.getItemAsync("zenite.session")).toBe("new-token");
});

test("a refused login says why, and stays", async () => {
  await openApp({ token: null, replies: { createSession: { status: 401, problem: "invalid_credentials" } } });

  await fillLogin();

  expect(screen).toHavePathname("/sign-in");
  expect(screen.getByText("E-mail ou senha incorretos.")).toBeOnTheScreen();
});

test("a session that ended goes back to the login and says so", async () => {
  await openApp({ replies: { getOverview: { status: 401, problem: "session_expired" } } });

  expect(screen).toHavePathname("/sign-in");
  expect(screen.getByText("Sua sessão terminou. Entre de novo.")).toBeOnTheScreen();
  expect(await SecureStore.getItemAsync("zenite.session")).toBeNull();
});

test("the bar at the bottom opens each screen", async () => {
  await openApp();

  for (const [name, path] of [
    ["Histórico", "/history"],
    ["Inversor", "/inverter"],
    ["Ajustes", "/settings"],
    ["Início", "/"],
  ] as const) {
    await press(name, "link");
    expect(screen).toHavePathname(path);
    expect(screen.getByRole("link", { name })).toBeSelected();
    expect(screen.getAllByRole("link", { selected: true })).toHaveLength(1);
  }
});

test("one background for all the tabs", async () => {
  await openApp();
  const backgrounds = () => screen.getAllByTestId("glow", { includeHiddenElements: true });

  for (const name of ["Histórico", "Inversor", "Ajustes", "Início"]) {
    await press(name, "link");
    await pass(1000);
  }
  expect(backgrounds()).toHaveLength(1);

  await press("Alertas", "button");
  expect(backgrounds()).toHaveLength(2);
});

test("pressing several tabs in a row ends on the last one", async () => {
  await openApp();

  for (const name of ["Histórico", "Inversor", "Ajustes"]) await fireEvent.press(screen.getByRole("link", { name }));
  await pass(1000);

  expect(screen).toHavePathname("/settings");
  expect(screen.getByRole("link", { selected: true })).toHaveAccessibleName("Ajustes");
  expect(screen.getByRole("heading", { name: "Ajustes" })).toBeOnTheScreen();
  expect(screen.queryByRole("heading", { name: "Inversor" })).toBeNull();
});

test("the alerts open over the tabs, and going back returns to the screen before", async () => {
  await openApp({ url: "/inverter" });

  await press("Ver todos");
  expect(screen).toHavePathname("/alerts");

  await press("Voltar");
  expect(screen).toHavePathname("/inverter");
});

test("from the alerts, the bar leaves nothing behind", async () => {
  await openApp();
  await press("Alertas", "button");
  expect(screen).toHavePathname("/alerts");
  expect(screen.queryAllByRole("link", { selected: true })).toHaveLength(0);

  await press("Histórico", "link");

  expect(screen).toHavePathname("/history");
  await testRouter.back("/");
});

test("opened by a link, the alerts still have where to go back to", async () => {
  await openApp({ url: "/alerts" });

  await press("Voltar");

  expect(screen).toHavePathname("/");
});

describe("address of the server", () => {
  const text = "Endereço do servidor inválido neste aplicativo.";

  test("missing", async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const api = await openApp();

    expect(screen.getByText(text)).toBeOnTheScreen();
    await pass(60_000);
    expect(api.calls).toHaveLength(0);
  });

  test("without HTTPS, in the real app", async () => {
    Object.assign(globalThis, { __DEV__: false });
    const api = await openApp();

    expect(screen.getByText(text)).toBeOnTheScreen();
    expect(api.calls).toHaveLength(0);
  });
});
