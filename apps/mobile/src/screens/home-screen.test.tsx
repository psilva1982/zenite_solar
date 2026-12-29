import { focusManager } from "@tanstack/react-query";
import { act, screen } from "expo-router/testing-library";

import {
  buildAlerts,
  buildCurve,
  buildFreshness,
  buildInverter,
  buildOverview,
  type FakeAnswer,
  type FakeReply,
} from "@zenite/core/testing";
import { styleOf } from "@zenite/ui/testing";

import { openApp, pass, press, pullDown } from "@/testing/open-app";

afterEach(() => focusManager.setFocused(undefined));

const NOON = "2026-12-29T12:00:00-03:00";
const at = (measuredAt: string | null, overrides = {}) => ({
  power: { powerKw: 4.08, collectorState: "online" as const, freshness: buildFreshness({ measuredAt, ...overrides }) },
});

async function expectScreen({ status, notice, card }: { status: string; notice: string | null; card: string }) {
  expect(screen.getByText(status)).toBeOnTheScreen();
  expect(screen.getByLabelText(card)).toBeOnTheScreen();
  if (notice) expect(screen.getByRole("alert")).toHaveTextContent(notice);
  else expect(screen.queryByRole("alert")).toBeNull();
}

describe("situations", () => {
  test("generating", async () => {
    await openApp();

    await expectScreen({ status: "Online · atualizado há 3 min", notice: null, card: "Potência agora" });
    for (const text of ["3,42 kW", "4,10 kW", "às 12:05", "18,6 kWh", "+8% que ontem", "512 kWh", "+5% que novembro", "R$ 486", "14,3 MWh"]) {
      expect(screen.getByText(text)).toBeOnTheScreen();
    }
    expect(screen.getByRole("img", { name: /^Curva de potência de hoje/ })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Alertas: Nenhum ativo" })).toBeOnTheScreen();
  });

  test("resting", async () => {
    const overview = buildOverview({ status: "resting", ...at("2026-12-29T18:42:00-03:00") });
    await openApp({ now: new Date("2026-12-29T20:00:00-03:00"), replies: { getOverview: { body: overview } } });

    await expectScreen({ status: "Em repouso · última leitura 18:42", notice: null, card: "Potência agora" });
    expect(screen.getByText("O inversor desliga à noite e volta a gerar ao amanhecer.")).toBeOnTheScreen();
    expect(screen.getByText("Dia encerrado")).toBeOnTheScreen();
  });

  test("no data", async () => {
    const overview = buildOverview({ status: "no_data", ...at(NOON) });
    await openApp({ now: new Date("2026-12-29T14:10:00-03:00"), replies: { getOverview: { body: overview } } });

    await expectScreen({
      status: "Sem dados há 2 h 10 min",
      notice: "O coletor não envia dados desde 12:00. Confira o Wi-Fi de casa.",
      card: "Última potência lida",
    });
    expect(screen.getByText("Até as 12:00")).toBeOnTheScreen();
  });

  test.each([
    ["solarman_unavailable", "Solarman sem resposta", "A Solarman não respondeu. Estes são os últimos números recebidos."],
    ["quota_exhausted", "Limite diário atingido", "O limite diário de chamadas acabou. Os números voltam a mudar mais tarde."],
  ] as const)("stale because of %s", async (staleReason, title, notice) => {
    const overview = buildOverview(at("2026-12-29T13:41:00-03:00", { stale: true, staleReason }));
    await openApp({ replies: { getOverview: { body: overview } } });

    await expectScreen({ status: `${title} · leitura de 13:41`, notice, card: "Última potência lida" });
  });

  test.each<[string, FakeReply, string, string]>([
    ["server down", "offline", "Servidor fora do ar", "Não consegui falar com o servidor. Estes são os últimos números recebidos."],
    [
      "server with an error",
      { status: 500, problem: "internal_error" },
      "Servidor com erro",
      "O servidor respondeu com erro. Estes são os últimos números recebidos.",
    ],
  ])("%s, with data in memory", async (_, reply, title, notice) => {
    const api = await openApp();
    api.setAll(reply);
    await pullDown();
    await pass(2000);

    await expectScreen({ status: `${title} · leitura de 13:50`, notice, card: "Última potência lida" });

    api.setAll({ body: null });
    api.set("getOverview", { body: buildOverview() });
    await press("Tentar de novo");
    await expectScreen({ status: "Online · atualizado há 3 min", notice: null, card: "Potência agora" });

    await pass(300);
    expect(screen.queryByText(notice, { includeHiddenElements: true })).toBeNull();
  });

  test("server down and nothing in memory: only the error", async () => {
    const api = await openApp({ replies: { getOverview: "offline", getInverter: "offline", getAlerts: "offline" } });
    await pass(2000);

    expect(screen.getByText("Não consegui falar com o servidor.")).toBeOnTheScreen();
    expect(screen.queryByText("Hoje")).toBeNull();
    expect(screen.queryByText("Alertas")).toBeNull();

    api.set("getOverview", { body: buildOverview() });
    await press("Tentar de novo");
    expect(screen.getByText("3,42 kW")).toBeOnTheScreen();
  });
});

test("an alarm shows up even with the list blocked", async () => {
  await openApp({
    replies: {
      getInverter: { body: buildInverter({ inverterState: "alarm" }) },
      getAlerts: { body: buildAlerts({ available: false, items: [] }) },
    },
  });

  expect(screen.getByRole("button", { name: "Alertas: Inversor em alarme" })).toBeOnTheScreen();
});

test("the blocked list is not the same as no alerts", async () => {
  await openApp({ replies: { getAlerts: { body: buildAlerts({ available: false, items: [] }) } } });

  expect(screen.getByRole("button", { name: "Alertas: Indisponível" })).toBeOnTheScreen();
});

test("numbers that do not exist are a dash", async () => {
  const overview = buildOverview({
    power: { powerKw: null, collectorState: "unknown", freshness: buildFreshness({ measuredAt: null }) },
    curve: buildCurve({ samples: [], peak: null }),
    today: { energyKwh: null, changeRatio: null, freshness: buildFreshness() },
    month: { energyKwh: null, changeRatio: null, savings: null, tariffPerKwh: 0.95, freshness: buildFreshness() },
    total: { energyKwh: null, freshness: buildFreshness() },
  });
  await openApp({ replies: { getOverview: { body: overview } } });

  expect(screen.getAllByText("—")).toHaveLength(5);
  expect(screen.getByText("Sem dados neste período")).toBeOnTheScreen();
});

test("pulling down reads everything again", async () => {
  const api = await openApp();

  await pullDown();

  expect([api.count("getOverview"), api.count("getInverter"), api.count("getAlerts")]).toEqual([2, 2, 2]);
});

test("the first load has empty cards, and an explanation when it takes too long", async () => {
  await openApp({ replies: { getOverview: "pending" } });

  expect(screen.getAllByLabelText("Carregando").length).toBeGreaterThan(1);
  expect(screen.queryByText(/kW/)).toBeNull();
  expect(screen.queryByText("Está demorando mais que o normal.")).toBeNull();

  await pass(10_000);
  expect(screen.getByText("Está demorando mais que o normal.")).toBeOnTheScreen();
});

test("on coming back the next day, the numbers of yesterday are not shown as of now", async () => {
  const api = await openApp();
  await act(async () => focusManager.setFocused(false));
  jest.setSystemTime(new Date("2026-12-30T08:00:00-03:00"));
  api.setAll("pending");
  await act(async () => focusManager.setFocused(true));
  await pass(0);

  await expectScreen({ status: "Atualizando · leitura de 29 dez, 13:50", notice: null, card: "Última potência lida" });
  expect(screen.getByText("29 dez")).toBeOnTheScreen();
  expect(screen.queryByText("+8% que ontem")).toBeNull();
});

test("an old list of alerts says its age", async () => {
  const freshness = buildFreshness({ stale: true, staleReason: "solarman_unavailable", fetchedAt: "2026-12-26T09:00:00-03:00" });
  await openApp({ replies: { getAlerts: { body: buildAlerts({ freshness }) } } });

  expect(screen.getByRole("button", { name: "Alertas: Nenhum ativo. Dados de 26 dez, 09:00" })).toBeOnTheScreen();
});

describe("the entrance of the cards", () => {
  /** Of what is entering, how far down it still is. */
  const heights = () =>
    screen
      .getAllByTestId("entrance")
      .map((element) => (styleOf(element).transform as { translateY: number }[])[1]?.translateY);
  const isAtRest = () => heights().every((height) => height === 0);

  test("the cards enter with the first data, and three readings later nothing enters again", async () => {
    let arrive = (_answer: FakeAnswer) => {};
    const api = await openApp({ replies: { getOverview: () => new Promise((resolve) => (arrive = resolve)) } });
    // Only the title: what waits does not enter.
    expect(heights()).toHaveLength(1);

    arrive({ body: buildOverview() });
    await pass(0);
    expect(heights()).toHaveLength(7);
    expect(heights().slice(1)).toEqual([46, 46, 46, 46, 46, 46]);
    await pass(2000);
    expect(isAtRest()).toBe(true);

    for (const powerKw of [3.5, 3.6, 3.7]) {
      api.set("getOverview", { body: buildOverview({ power: { powerKw, collectorState: "online", freshness: buildFreshness() } }) });
      await pullDown();
      expect(isAtRest()).toBe(true);
    }
    expect(screen.getByText("3,70 kW")).toBeOnTheScreen();
  });

  test("cards that left with a failure come back in their places", async () => {
    const api = await openApp({ url: "/history" });
    await pass(2000);
    api.set("getGeneration", { status: 502, problem: "solarman_unavailable" });
    await press("Ano");
    expect(screen.queryByText("Resumo do mês")).toBeNull();

    await press("Mês");
    expect(isAtRest()).toBe(true);
  });

  test("a tab already seen does not enter again", async () => {
    await openApp();
    await pass(2000);
    await press("Histórico", "link");
    await pass(2000);
    await press("Início", "link");

    expect(isAtRest()).toBe(true);
  });
});
