import { screen } from "expo-router/testing-library";

import { buildAlerts, buildOverview } from "@zenite/core/testing";

import { openApp } from "@/testing/open-app";

const open = (replies = {}) => openApp({ url: "/alerts", replies });

test("lists the alerts of the month", async () => {
  await open();

  for (const text of ["Nenhum alerta ativo", "Inversor e coletor online", "Dezembro", "Grid overvoltage", "11 dez, 13:32 · durou 4 min"]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
  expect(screen.getAllByText("Aviso")).toHaveLength(3);
});

test("the blocked list keeps the state of the equipment", async () => {
  await open({ getAlerts: { body: buildAlerts({ available: false, items: [] }) } });

  expect(screen.getByText("Inversor e coletor online")).toBeOnTheScreen();
  expect(
    screen.getByText("Histórico de alertas indisponível. A Solarman ainda não liberou a lista para este aplicativo."),
  ).toBeOnTheScreen();
});

test("a month without alerts", async () => {
  await open({ getAlerts: { body: buildAlerts({ items: [] }) } });

  expect(screen.getByText("Nenhum alerta em dezembro.")).toBeOnTheScreen();
});

test("a failure of the list has its own text", async () => {
  await open({ getAlerts: { status: 502, problem: "solarman_unavailable" } });

  expect(screen.getByText("Inversor e coletor online")).toBeOnTheScreen();
  expect(screen.getByText("A Solarman não respondeu e ainda não há dados salvos.")).toBeOnTheScreen();
  expect(screen.queryByText("Nenhum alerta em dezembro.")).toBeNull();
});

test("shows the notice of the situation", async () => {
  await open({ getOverview: { body: buildOverview({ status: "no_data" }) } });

  expect(screen.getByRole("alert")).toHaveTextContent(/^O coletor não envia dados desde/);
  expect(screen.getByText("Coletor sem enviar dados")).toBeOnTheScreen();
});
