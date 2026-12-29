import { userEvent } from "@testing-library/react-native";
import { act, fireEvent, screen } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";
import { Alert, type AlertButton } from "react-native";

import { openApp, pass, press } from "@/testing/open-app";

const open = (replies = {}) => openApp({ url: "/settings", replies });

async function typeTariff(text: string) {
  const field = screen.getByLabelText("Tarifa de energia (R$/kWh)");
  await userEvent.clear(field);
  await userEvent.type(field, text);
  await fireEvent(field, "blur");
  await pass(0);
}

test("shows the account, the tariff and the interval", async () => {
  await open();

  for (const text of [
    "me@example.com",
    "Conectado",
    "Expira em 52 dias",
    "No máximo 494 chamadas por dia, das 548 do plano gratuito da Solarman.",
  ]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
  expect(screen.getByLabelText("Tarifa de energia (R$/kWh)")).toHaveDisplayValue("0,95");
  expect(screen.getByRole("button", { name: "5 min" })).toBeSelected();
});

test("the tariff is saved on leaving the field", async () => {
  const api = await open();

  await typeTariff("1,02");

  expect(api.calls.find(({ operation }) => operation === "updateSettings")?.body).toEqual({ tariffPerKwh: 1.02, refreshIntervalMinutes: 5 });
  expect(screen.getByText("Salvo")).toBeOnTheScreen();
});

test("what is not a tariff is not sent", async () => {
  const api = await open();

  await typeTariff("abc");

  expect(api.count("updateSettings")).toBe(0);
  expect(screen.getByText("Digite um valor como 0,95.")).toBeOnTheScreen();
});

test("a failure on saving is said, and the interval goes back", async () => {
  await open({ updateSettings: "offline" });

  await press("10 min");

  expect(screen.getByText("Não consegui falar com o servidor.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "5 min" })).toBeSelected();
});

test("the interval is saved at once", async () => {
  const api = await open();

  await press("10 min");

  expect(api.calls.find(({ operation }) => operation === "updateSettings")?.body).toEqual({ tariffPerKwh: 0.95, refreshIntervalMinutes: 10 });
  expect(screen.getByRole("button", { name: "10 min" })).toBeSelected();
});

test("says when the server is down, and still lets the person leave", async () => {
  await open({ getSettings: "offline", getCurrentSession: "offline" });
  await pass(2000);

  expect(screen.getByText("Fora do ar")).toBeOnTheScreen();
  expect(screen.getByText("Não consegui falar com o servidor.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Sair deste aparelho" })).toBeOnTheScreen();
});

test("leaving asks first, and then goes back to the login", async () => {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  const api = await open();

  await press("Sair deste aparelho");
  expect(api.count("deleteCurrentSession")).toBe(0);
  const [, , buttons] = alert.mock.lastCall as [string, string, AlertButton[]];
  expect(buttons.map(({ text }) => text)).toEqual(["Cancelar", "Sair"]);

  await act(async () => buttons[1]?.onPress?.());
  await pass(0);

  expect(api.count("deleteCurrentSession")).toBe(1);
  expect(screen).toHavePathname("/sign-in");
  expect(await SecureStore.getItemAsync("zenite.session")).toBeNull();
});
