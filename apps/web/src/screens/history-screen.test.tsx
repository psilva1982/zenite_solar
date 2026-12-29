import { act, screen } from "@testing-library/react";

import { buildGeneration, buildNovember, type FakeCall } from "@zenite/core/testing";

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

describe("from a period to another", () => {
  const getGeneration = ({ params }: FakeCall) => ({
    body: params.date === "2026-11" ? buildNovember() : buildGeneration(params.period as "month"),
  });
  const heading = () => screen.getByRole("heading", { name: "Histórico" });
  const december = whole("512 kWh no mês, até o dia 29");

  test("a period already seen shows up without a wait", async () => {
    await openPanel({ url: "/history", replies: { getGeneration } });
    await press("Mês anterior");
    await pass(500);
    await pass(10);
    expect(screen.getByText(whole("560 kWh no mês"))).toBeTruthy();

    await press("Próximo mês");

    expect(screen.getByText(december)).toBeTruthy();
    expect(screen.queryByLabelText("Carregando")).toBeNull();
  });

  test("while a new period loads nothing of the old one is on the screen, and the shape stays", async () => {
    const api = await openPanel({ url: "/history" });
    api.set("getGeneration", "pending");
    const cards = screen.getAllByRole("region");

    await press("Mês anterior");

    expect(screen.getAllByLabelText("Carregando")).toHaveLength(1);
    expect(screen.getAllByTestId("bar")).toHaveLength(29);
    for (const text of [/512/, "23,8 kWh · 14 dez", "Melhor dia", "Resumo do mês", "Últimos dias", "28 dez"]) {
      expect(screen.queryByText(text)).toBeNull();
    }
    expect(document.querySelectorAll('[role="table"] [role="row"]')).toHaveLength(6);
    expect(screen.queryByRole("button", { name: "Ver todos" })).toBeNull();
    // A card that is mounted again forgets its size.
    for (const card of cards) expect(card.isConnected).toBe(true);
  });

  test("a period is not another page: the same one goes on", async () => {
    await openPanel({ url: "/history" });
    const before = heading();

    await press("Ano");
    expect(heading()).toBe(before);
    expect(pressed()).toBe("Ano");

    await goBack();
    expect(heading()).toBe(before);
    expect(pressed()).toBe("Mês");
    expect(screen.getByText(december)).toBeTruthy();
  });

  test("a choice goes back to the top of the page, and an arrow does not", async () => {
    await openPanel({ url: "/history" });
    const page = screen.getByRole("main");
    act(() => {
      page.scrollTop = 300;
    });

    await press("Mês anterior");
    expect(page.scrollTop).toBe(300);
    await press("Ano");
    expect(page.scrollTop).toBe(0);
  });

  test("another page is mounted again", async () => {
    await openPanel({ url: "/history" });
    const before = heading();

    await press("Inversor", "link");
    await goBack();

    expect(heading()).not.toBe(before);
  });

  test("the table opened whole is short again in another period", async () => {
    await openPanel({ url: "/history", replies: { getGeneration } });
    await press("Ver todos");
    await press("Mês anterior");
    await pass(500);
    await pass(10);

    expect(document.querySelectorAll('[role="table"] [role="row"]')).toHaveLength(6);
  });
});
