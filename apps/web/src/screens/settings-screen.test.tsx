import { screen } from "@testing-library/react";

import { address, openPanel, pass, press, section, user } from "@/testing/open-panel";

const open = (replies = {}) => openPanel({ url: "/settings", replies });

test("shows the connection, the tariff and the interval", async () => {
  await open();

  expect(section("Conexão com a Solarman").getByText(/^Conectado como me@example\.com · sessão expira em \d+ dias$/)).toBeTruthy();
  expect(screen.getByLabelText<HTMLInputElement>("Tarifa de energia (R$/kWh)").value).toBe("0,95");
  expect(section("Atualização").getByRole("button", { name: "5 min", pressed: true })).toBeTruthy();
});

test("the tariff is saved with Enter, and the interval at once", async () => {
  const api = await open();
  const field = screen.getByLabelText("Tarifa de energia (R$/kWh)");

  await user().clear(field);
  await user().type(field, "1,02{Enter}");
  await pass(0);
  expect(screen.getByText("Salvo")).toBeTruthy();
  await press("10 min");

  const sent = api.calls.filter(({ operation }) => operation === "updateSettings").map(({ body }) => body);
  expect(sent).toEqual([
    { tariffPerKwh: 1.02, refreshIntervalMinutes: 5 },
    { tariffPerKwh: 1.02, refreshIntervalMinutes: 10 },
  ]);
});

test("leaving closes the session", async () => {
  const api = await open();
  await press("Sair");

  expect(api.count("deleteCurrentSession")).toBe(1);
  expect(address()).toBe("/sign-in");
});

test("without the server the person does not leave, because only it deletes the cookie", async () => {
  const api = await open({ deleteCurrentSession: "offline" });
  await press("Sair");

  expect(section("Acesso").getByRole("alert").textContent).toBe("Não consegui sair. O servidor não respondeu.");
  expect(address()).toBe("/settings");

  api.set("deleteCurrentSession", { status: 204, body: "" });
  await press("Sair");
  expect(address()).toBe("/sign-in");
});

test("the menu and the settings agree about the server", async () => {
  const api = await open();
  api.set("getOverview", "offline");
  await pass(6 * 60_000);

  expect(screen.getAllByText("Servidor fora do ar")).toHaveLength(2);
  expect(screen.queryByText(/^Conectado como/)).toBeNull();
});
