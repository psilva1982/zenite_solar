import { screen } from "@testing-library/react";

import { buildAlerts, buildFreshness, buildOverview } from "@zenite/core/testing";

import { address, openPanel, pass, press, rowsOf, section, whole } from "@/testing/open-panel";

test("shows the numbers of now, with the long texts", async () => {
  await openPanel();

  for (const text of [
    "Terça, 29 de dezembro de 2026 · Gerando normalmente",
    "Pico de hoje 4,10 kW às 12:05",
    "18,6 kWh",
    "+8% que ontem neste horário",
    "+5% que novembro até o dia 29",
    "Economia estimada no mês",
    "Tarifa de R$ 0,95/kWh, definida em Ajustes",
  ]) {
    expect(screen.getByText(whole(text))).toBeTruthy();
  }
  // In its card and in the table of measurements.
  expect(screen.getAllByText(whole("3,42 kW"))).toHaveLength(2);
});

test("the generation begins with the year, changes in its own card, and a bar opens the history", async () => {
  await openPanel();
  const card = section("Geração");
  expect(card.getByRole("button", { name: "Ano", pressed: true })).toBeTruthy();
  expect(card.getByText("Energia gerada por mês em 2026")).toBeTruthy();
  expect(card.getByText(whole("5.652 kWh no ano"))).toBeTruthy();

  await press("Mês");
  expect(card.getByText("Geração por dia em dezembro de 2026")).toBeTruthy();
  expect(address()).toBe("/");

  await press("14 dez: 23,8 kWh");
  expect(address()).toBe("/history?period=day&date=2026-12-14");
});

test("the plant, the curve and the measurements", async () => {
  await openPanel();

  expect(section("Minha usina").getByText("2 strings (DC1, DC2)")).toBeTruthy();
  expect(section("Minha usina").getByText("14,3 MWh")).toBeTruthy();
  expect(section("Curva de hoje").getByRole("img", { name: /^Curva de potência de hoje/ })).toBeTruthy();
  expect(rowsOf("Strings e saída").at(-1)).toBe("Saída CA | 221 V | 15,5 A | 3,42 kW");
  expect(screen.getByText("Temperatura do inversor 46 °C · Rede 60,0 Hz")).toBeTruthy();
});

test("the alerts have the state, the latest one, and the way to the others", async () => {
  await openPanel();
  const card = section("Alertas");
  expect(card.getByText("Nenhum alerta ativo")).toBeTruthy();
  expect(card.getAllByText(/durou/)).toHaveLength(1);

  await press("Ver histórico de alertas", "link");
  expect(address()).toBe("/inverter");
});

test("a list blocked by Solarman is not an empty list", async () => {
  await openPanel({ replies: { getAlerts: { body: buildAlerts({ available: false, items: [] }) } } });

  expect(section("Alertas").getByText(/^Histórico de alertas indisponível/)).toBeTruthy();
  expect(section("Alertas").getByText("Inversor e coletor online")).toBeTruthy();
});

test("at rest, the curve says why there is no power", async () => {
  await openPanel({ replies: { getOverview: { body: buildOverview({ status: "resting" }) } } });
  expect(section("Curva de hoje").getByText("O inversor desliga à noite e volta a gerar ao amanhecer.")).toBeTruthy();
});

test("a failure of one block keeps the others", async () => {
  await openPanel({
    replies: {
      getInverter: { status: 502, problem: "solarman_unavailable" },
      getGeneration: { status: 429, problem: "quota_exhausted" },
    },
  });

  expect(screen.getByText(whole("3,42 kW"))).toBeTruthy();
  expect(section("Geração").getByRole("alert").textContent).toBe("O limite diário de chamadas à Solarman acabou. Tente mais tarde.");
  expect(section("Strings e saída").getByRole("alert").textContent).toBe("A Solarman não respondeu e ainda não há dados salvos.");
});

test("without anything in memory, only the error shows", async () => {
  await openPanel({ replies: { getOverview: { status: 502, problem: "solarman_unavailable" } } });

  expect(screen.getAllByRole("alert").map(({ textContent }) => textContent)).toEqual([
    "A Solarman não respondeu e ainda não há dados salvos.",
  ]);
});

test("Atualizar reads again", async () => {
  const api = await openPanel();
  const before = api.count("getOverview");
  await press("Atualizar");
  expect(api.count("getOverview")).toBe(before + 1);
});

test("the curve of yesterday is not of today", async () => {
  const api = await openPanel();
  api.setAll("offline");
  jest.setSystemTime(new Date("2026-12-30T08:00:00-03:00"));
  await press("Atualizar");
  await pass(31_000);

  expect(screen.queryByText("Curva de hoje")).toBeNull();
  expect(section("Curva de 29 dez").getByText("Potência ao longo do dia, em kW")).toBeTruthy();
});

test("an old list of alerts says its age", async () => {
  const freshness = buildFreshness({ stale: true, staleReason: "solarman_unavailable", fetchedAt: "2026-12-26T09:00:00-03:00" });
  await openPanel({ replies: { getAlerts: { body: buildAlerts({ freshness }) } } });

  expect(section("Alertas").getByText("Dados de 26 dez, 09:00")).toBeTruthy();
});

test("the generation that stopped updating says when it was read", async () => {
  const api = await openPanel();
  api.set("getGeneration", { status: 500, problem: "internal_error" });
  await press("Atualizar");

  expect(section("Geração").getByText("Dados de 13:52")).toBeTruthy();
});

test("the card Geração changes the period without closing", async () => {
  const api = await openPanel();
  const card = section("Geração");
  const before = card.getAllByTestId("bar");
  api.set("getGeneration", "pending");

  await press("Mês");
  expect(card.getAllByLabelText("Carregando")).toHaveLength(1);
  expect(card.queryByText(whole("5.652 kWh no ano"))).toBeNull();
  expect(card.getAllByTestId("bar")).toEqual(before);

  await press("Ano");
  expect(card.getByText(whole("5.652 kWh no ano"))).toBeTruthy();
  expect(card.queryByLabelText("Carregando")).toBeNull();
  expect(card.getAllByTestId("bar")).toEqual(before);
});
