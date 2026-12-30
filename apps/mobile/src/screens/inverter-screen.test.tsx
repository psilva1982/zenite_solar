import { screen } from "expo-router/testing-library";

import { buildAlerts, buildFreshness, buildInverter, buildOverview } from "@zenite/core/testing";

import { openApp, press, pullDown } from "@/testing/open-app";

const open = (replies = {}) => openApp({ url: "/inverter", replies });

test("shows the strings, the output and the equipment", async () => {
  await open();

  for (const text of [
    "Bedin Solar on-grid · gerando normalmente",
    "String DC1",
    "1,78 kW",
    "312 V · 5,7 A",
    "String DC2",
    "Saída para a rede (CA)",
    "221 V · 15,5 A",
    "60,0 Hz",
    "46 °C",
    "Online · há 3 min",
    "5,5 kWp",
  ]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
});

test("shows only the latest alert, and opens the others", async () => {
  await open();

  expect(screen.getByText("23 dez, 14:10 · durou 25 min")).toBeOnTheScreen();
  expect(screen.queryByText("Grid overvoltage")).toBeNull();
  await press("Ver todos");
  expect(screen).toHavePathname("/alerts");
});

test("old measurements have a time and a notice", async () => {
  const freshness = buildFreshness({ measuredAt: "2026-12-29T12:00:00-03:00" });
  await open({
    getOverview: { body: buildOverview({ status: "no_data", power: { powerKw: 4.08, collectorState: "online", freshness } }) },
    getInverter: { body: buildInverter({ freshness }) },
  });

  expect(screen.getByRole("alert")).toHaveTextContent(/desde 12:00/);
  expect(screen.getAllByText("Última leitura 12:00")).toHaveLength(3);
});

test("without measurements, dashes", async () => {
  await open({
    getInverter: {
      body: buildInverter({ strings: [], ac: { voltage: null, current: null, powerKw: null, frequencyHz: null }, temperatureC: null }),
    },
  });

  expect(screen.queryByText("String DC1")).toBeNull();
  expect(screen.getAllByText("—").length).toBeGreaterThanOrEqual(3);
});

test("a failure of its own has its own text", async () => {
  const api = await open({ getInverter: { status: 502, problem: "solarman_unavailable" } });

  expect(screen.getByRole("heading", { name: "Inversor" })).toBeOnTheScreen();
  expect(screen.getByText("A Solarman não respondeu e ainda não há dados salvos.")).toBeOnTheScreen();

  api.set("getInverter", { body: buildInverter() });
  await press("Tentar de novo");
  expect(screen.getByText("1,78 kW")).toBeOnTheScreen();
});

test("without alerts in the month, or without the list, says so", async () => {
  await open({ getAlerts: { body: buildAlerts({ items: [] }) } });
  expect(screen.getByText("Nenhum alerta em dezembro.")).toBeOnTheScreen();
});

test("measurements that stopped updating say when they were read, and so do the alerts", async () => {
  const api = await openApp({ url: "/inverter" });
  api.set("getInverter", { status: 500, problem: "internal_error" });
  api.set("getAlerts", { status: 500, problem: "internal_error" });
  await pullDown();

  expect(screen.getAllByText("Última leitura 13:50")).toHaveLength(3);
  expect(screen.getByText("Dados de 13:52")).toBeOnTheScreen();
});
