import { screen } from "@testing-library/react";

import { buildAlerts, buildInverter } from "@zenite/core/testing";

import { openPanel, rowsOf, section, whole } from "@/testing/open-panel";

const open = (replies = {}) => openPanel({ url: "/inverter", replies });

test("shows the measurements and the equipment", async () => {
  await open();

  expect(screen.getByText("Bedin Solar on-grid · gerando normalmente")).toBeTruthy();
  for (const text of ["1,78 kW", "1,74 kW", "221 V · 15,5 A · 60,0 Hz", "46 °C", "Lida há 3 min"]) {
    expect(screen.getByText(whole(text))).toBeTruthy();
  }
  expect(section("Equipamentos").getByText("0000000000")).toBeTruthy();
});

test("the alerts of the month in a table", async () => {
  await open();

  expect(section("Alertas").getByText("Nenhum ativo")).toBeTruthy();
  expect(rowsOf("Alertas de dezembro")).toEqual([
    "Alerta | Quando | Nível | Duração",
    "Collector offline | 23 dez, 14:10 | Aviso | 25 min",
    "Grid overvoltage | 11 dez, 13:32 | Aviso | 4 min",
    "Collector offline | 2 dez, 09:05 | Aviso | 1 h 12 min",
  ]);
});

test("an alarm shows even with the list blocked", async () => {
  await open({
    getInverter: { body: buildInverter({ inverterState: "alarm" }) },
    getAlerts: { body: buildAlerts({ available: false, items: [] }) },
  });

  expect(section("Alertas").getByText("Inversor em alarme")).toBeTruthy();
  expect(section("Alertas").getByText(/^Histórico de alertas indisponível/)).toBeTruthy();
  expect(screen.queryByRole("table")).toBeNull();
});

test("a failure of the alerts keeps the measurements", async () => {
  await open({ getAlerts: { status: 500, problem: "internal_error" } });

  expect(screen.getByText(whole("1,78 kW"))).toBeTruthy();
  expect(section("Alertas").getByRole("alert").textContent).toBe("Algo deu errado no servidor. Tente de novo.");
});
