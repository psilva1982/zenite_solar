import { screen } from "expo-router/testing-library";

import { buildGeneration, buildNovember, buildOverview, type FakeCall } from "@zenite/core/testing";

import { openApp, pass, press } from "@/testing/open-app";

const open = (replies = {}) => openApp({ url: "/history", replies });
const byPeriod = ({ params }: FakeCall) => ({ body: buildGeneration(params.period as "day") });

test("opens in the current month", async () => {
  await open();

  expect(screen.getByRole("button", { name: "Mês" })).toBeSelected();
  for (const text of ["Dezembro de 2026", "1 a 29 dez", "512 kWh no mês", "17,7 kWh", "23,8 kWh · 14 dez", "R$ 486"]) {
    expect(screen.getByText(text)).toBeOnTheScreen();
  }
  expect(screen.queryByText("Novembro inteiro")).toBeNull();
  expect(screen.getByRole("button", { name: "Próximo mês" })).toBeDisabled();
});

test("any day is four presses away: total, year, month and day", async () => {
  const api = await open();

  await press("Total");
  expect(screen.getByText("Desde a instalação")).toBeOnTheScreen();
  await press("2026: 5.652 kWh");
  expect(screen.getByText("5.652 kWh no ano")).toBeOnTheScreen();
  await press("dezembro: 512 kWh");
  expect(screen.getByText("Dezembro de 2026")).toBeOnTheScreen();
  await press("14 dez: 23,8 kWh");

  expect(screen.getByText("14 de dezembro de 2026")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Dia" })).toBeSelected();
  expect(screen.getByRole("img", { name: /^Curva de potência/ })).toBeOnTheScreen();
  expect(api.calls.at(-1)?.params).toEqual({ period: "day", date: "2026-12-14" });
});

test("the period buttons open the current one", async () => {
  await open();

  await press("Dia");
  expect(screen.getByText("29 de dezembro de 2026")).toBeOnTheScreen();
  await press("Ano");
  expect(screen.getByText("2026")).toBeOnTheScreen();
});

test("while another period loads, the old numbers are gone", async () => {
  const api = await open();
  api.set("getGeneration", "pending");

  await press("Mês anterior");
  expect(screen.getByText("Novembro de 2026")).toBeOnTheScreen();
  expect(screen.queryByText("512 kWh no mês")).toBeNull();
  expect(screen.getAllByLabelText("Carregando").length).toBeGreaterThan(0);

  await pass(1000);
  expect(screen.queryByText("512 kWh no mês")).toBeNull();
});

test("a failure of the history does not take the rest away", async () => {
  const api = await open({ getGeneration: { status: 429, problem: "quota_exhausted" } });

  expect(screen.getByText("O limite diário de chamadas à Solarman acabou. Tente mais tarde.")).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: "Mês" })).toBeOnTheScreen();
  expect(screen.getByText("Dezembro de 2026")).toBeOnTheScreen();

  api.set("getGeneration", byPeriod);
  await press("Tentar de novo");
  expect(screen.getByText("512 kWh no mês")).toBeOnTheScreen();
});

test("a period without data has no bars", async () => {
  await open({
    getGeneration: { body: buildGeneration("month", { energy: null, totalKwh: null, averageKwh: null, best: null, worst: null, savings: null }) },
  });

  expect(screen.getByText("Sem dados neste período")).toBeOnTheScreen();
  expect(screen.getByText("— no mês")).toBeOnTheScreen();
});

test("shows the notice of the situation", async () => {
  await open({ getOverview: { body: buildOverview({ status: "no_data" }) } });

  expect(screen.getByRole("alert")).toHaveTextContent(/^O coletor não envia dados desde/);
  expect(screen.getByText("512 kWh no mês")).toBeOnTheScreen();
});

const hidden = { includeHiddenElements: true };

test("a period already seen shows up without a wait", async () => {
  await open({ getGeneration: (call: FakeCall) => (call.params.date === "2026-11" ? { body: buildNovember() } : byPeriod(call)) });
  await press("Mês anterior");
  await pass(500);
  await pass(0);
  expect(screen.getByText("560 kWh no mês")).toBeOnTheScreen();

  await press("Próximo mês");

  expect(screen.getByText("512 kWh no mês")).toBeOnTheScreen();
  expect(screen.queryByLabelText("Carregando")).toBeNull();
});

test("while a new period loads nothing of the old one is on the screen, and the shape stays", async () => {
  const api = await open();
  api.set("getGeneration", "pending");

  await press("Mês anterior");

  expect(screen.getAllByLabelText("Carregando")).toHaveLength(1);
  expect(screen.getAllByTestId("bar", hidden)).toHaveLength(29);
  for (const text of [/512/, "23,8 kWh · 14 dez", "Melhor dia", "Hoje", "Resumo do mês"]) {
    expect(screen.queryByText(text, hidden)).toBeNull();
  }
  expect(screen.queryByRole("button", { name: /kWh$/ })).toBeNull();
});
