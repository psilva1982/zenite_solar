import { screen } from "@testing-library/react";

import { buildGeneration } from "@zenite/core/testing";

import { address, goBack, openPanel, pass, press, rowsOf, section, whole } from "@/testing/open-panel";

const pressed = () => screen.getByRole("button", { pressed: true }).textContent;

test("opens in the current month, with what only the panel shows", async () => {
  await openPanel({ url: "/history" });

  expect(pressed()).toBe("Mês");
  for (const text of ["Geração por dia em dezembro de 2026", "Dezembro de 2026", "512 kWh no mês, até o dia 29"]) {
    expect(screen.getByText(whole(text))).toBeTruthy();
  }
  expect(section("Resumo do mês").getByText("Novembro inteiro")).toBeTruthy();
});

test("the address says the period", async () => {
  const api = await openPanel({ url: "/history?period=year&date=2025" });

  expect(pressed()).toBe("Ano");
  expect(screen.getByText("Energia gerada por mês em 2025")).toBeTruthy();
  expect(api.calls.filter(({ operation }) => operation === "getGeneration").map(({ params }) => params)).toContainEqual({
    period: "year",
    date: "2025",
  });
});

test.each(["?period=week", "?period=month&date=2026-13", "?period=day&date=2099-01-01", "?date=x&date=y&period=year&period=day"])(
  "%s opens the current month",
  async (search) => {
    await openPanel({ url: `/history${search}` });
    expect(screen.getByText("Dezembro de 2026")).toBeTruthy();
  },
);

test("a bar opens its period in a new address, and the browser comes back", async () => {
  await openPanel({ url: "/history?period=year&date=2026" });

  await press("maio: 380 kWh");
  expect(address()).toBe("/history?period=month&date=2026-05");
  expect(screen.getByText("Maio de 2026")).toBeTruthy();

  await goBack();
  expect(address()).toBe("/history?period=year&date=2026");
  expect(pressed()).toBe("Ano");
});

test("the arrows change the address at once, without filling the history of the browser nor reading each period", async () => {
  const api = await openPanel({ url: "/" });
  await press("Histórico", "link");
  const readings = api.count("getGeneration");

  for (const month of ["2026-11", "2026-10", "2026-09"]) {
    await press("Mês anterior");
    expect(address()).toBe(`/history?period=month&date=${month}`);
  }
  expect(api.count("getGeneration")).toBe(readings);
  await pass(500);
  expect(api.count("getGeneration")).toBe(readings + 1);
  expect(api.calls.at(-1)?.params).toEqual({ period: "month", date: "2026-09" });

  await goBack();
  expect(address()).toBe("/");
});

test("the total has no date", async () => {
  await openPanel({ url: "/history" });
  await press("Total");
  expect(address()).toBe("/history?period=total");
  expect(screen.getByText("Desde a instalação")).toBeTruthy();
});

test("the table shows the latest days, then all of them, and a row opens its day", async () => {
  await openPanel({ url: "/history" });

  expect(rowsOf("Últimos dias").slice(0, 3)).toEqual([
    "Dia | Geração | Em relação à média | Economia",
    "Hoje, 29 dez | 18,6 kWh | +5% | R$ 17,67",
    "28 dez | 12,3 kWh | −31% | R$ 11,69",
  ]);
  expect(rowsOf("Últimos dias")).toHaveLength(6);

  await press("Ver todos");
  expect(rowsOf("Últimos dias")).toHaveLength(30);

  await press("28 dez");
  expect(address()).toBe("/history?period=day&date=2026-12-28");
  expect(screen.queryByRole("table")).toBeNull();
});

test("a failure of the history keeps the period on the screen", async () => {
  const api = await openPanel({ url: "/history", replies: { getGeneration: { status: 502, problem: "solarman_unavailable" } } });
  expect(screen.getByText("Dezembro de 2026")).toBeTruthy();
  expect(screen.getByRole("alert").textContent).toBe("A Solarman não respondeu e ainda não há dados salvos.");

  api.set("getGeneration", ({ params }) => ({ body: buildGeneration(params.period as "month") }));
  await press("Tentar de novo");
  expect(screen.getByText(whole("512 kWh no mês, até o dia 29"))).toBeTruthy();
});
