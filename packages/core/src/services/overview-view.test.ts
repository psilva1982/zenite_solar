import type { Overview } from "@zenite/api-client";

import { AppError, type AppErrorCode } from "../errors/app-error";
import { joinQuantity } from "../formats/numbers";
import { buildCurve, buildFreshness, buildOverview, buildSamples, NOW } from "../testing/fixtures";

import { buildOverviewView, staleNote } from "./overview-view";
import { describeSituation } from "./situation";

const view = (overview: Overview = buildOverview(), now = NOW, code: AppErrorCode | null = null, answeredAt = now.getTime()) =>
  buildOverviewView(overview, describeSituation({ overview, error: code && new AppError(code), answeredAt, now }), now);

/** Every block read and fetched at the same moment. */
const readAt = (instant: string, overrides: Partial<Overview> = {}): Overview => {
  const freshness = buildFreshness({ measuredAt: instant, fetchedAt: instant });
  const overview = buildOverview(overrides);
  return {
    ...overview,
    power: { ...overview.power, freshness },
    today: { ...overview.today, freshness },
    month: { ...overview.month, freshness },
    total: { ...overview.total, freshness },
  };
};

test("a normal afternoon", () => {
  const { power, today, month, savings, total, panelSubtitle } = view();

  expect(power).toMatchObject({ title: "Potência agora", tag: { label: "Pico de hoje", value: "4,10 kW", detail: "às 12:05" }, caption: null });
  expect(joinQuantity(power.quantity)).toBe("3,42 kW");
  expect(today).toEqual({
    title: "Hoje",
    panelTitle: "Hoje",
    quantity: { value: "18,6", unit: "kWh" },
    note: { strong: "+8%", text: "que ontem", panelText: "que ontem neste horário" },
  });
  expect(month).toEqual({
    title: "Este mês",
    panelTitle: "Este mês",
    quantity: { value: "512", unit: "kWh" },
    note: { strong: "+5%", text: "que novembro", panelText: "que novembro até o dia 29" },
  });
  expect(savings).toEqual({
    title: "Economia no mês",
    panelTitle: "Economia estimada no mês",
    quantity: { value: "486", unit: "R$", unitFirst: true },
    note: { strong: null, text: "Tarifa R$ 0,95/kWh", panelText: "Tarifa de R$ 0,95/kWh, definida em Ajustes" },
  });
  expect(total).toMatchObject({ title: "Total gerado", quantity: { value: "14,3", unit: "MWh" }, note: { text: "Desde a instalação" } });
  expect(panelSubtitle).toBe("Terça, 29 de dezembro de 2026 · Gerando normalmente");
});

test("in January, the previous month is December", () => {
  const { month } = view(readAt("2027-01-02T10:00:00-03:00"), new Date("2027-01-02T10:01:00-03:00"));

  expect(month.note).toMatchObject({ text: "que dezembro", panelText: "que dezembro até o dia 2" });
});

test("with a notice, the numbers say until when they go", () => {
  const { power, today, month } = view(readAt("2026-12-29T12:00:00-03:00", { status: "no_data" }));

  expect(power).toMatchObject({ title: "Última potência lida", tag: { label: "Última leitura", value: "12:00", detail: null } });
  expect(power.curve.description).toContain("interrompida às");
  expect(today).toMatchObject({ title: "Hoje", note: { strong: null, text: "Até as 12:00", panelText: "Até as 12:00" } });
  expect(month.note).toMatchObject({ strong: "+5%" });
});

test("numbers kept from yesterday are not of today", () => {
  const nextMorning = new Date("2026-12-30T08:00:00-03:00");
  const { today, month, savings, total } = view(readAt("2026-12-29T13:55:00-03:00"), nextMorning, "server_unreachable");

  expect(today).toMatchObject({ title: "29 dez", panelTitle: "29 dez", note: { text: "Até as 13:55" } });
  for (const card of [month, savings, total]) expect(card.note?.text).toBe("Dados de 29 dez, 13:55");
});

test("numbers kept from last month are not of this month", () => {
  const { month, savings } = view(
    readAt("2026-12-31T23:50:00-03:00"),
    new Date("2027-01-01T07:00:00-03:00"),
    "server_unreachable",
  );

  expect(month.title).toBe("Dezembro");
  expect(savings).toMatchObject({ title: "Economia em dezembro", panelTitle: "Economia estimada em dezembro" });
});

test("a collector silent since yesterday does not turn into zero today", () => {
  const overview = readAt("2026-12-28T15:00:00-03:00", { status: "no_data" });
  const fetchedNow = buildFreshness({ measuredAt: "2026-12-28T15:00:00-03:00" });
  const { today } = view({ ...overview, today: { energyKwh: 0, changeRatio: null, freshness: fetchedNow } });

  expect(today).toMatchObject({ title: "Hoje", quantity: { value: "—" }, note: { text: "Sem leitura desde 28 dez, 15:00" } });
});

test("after the sunset", () => {
  const now = new Date("2026-12-29T20:00:00-03:00");
  const { power, today, panelSubtitle } = view(readAt("2026-12-29T18:42:00-03:00", { status: "resting" }), now);

  expect(power).toMatchObject({ title: "Potência agora", caption: "O inversor desliga à noite e volta a gerar ao amanhecer." });
  expect(today).toMatchObject({ title: "Hoje", note: { strong: null, text: "Dia encerrado" } });
  expect(panelSubtitle).toBe("Terça, 29 de dezembro de 2026 · Em repouso");
});

test("before the sunrise", () => {
  const now = new Date("2026-12-29T04:30:00-03:00");
  const measuredAt = "2026-12-28T18:42:00-03:00";
  const freshness = buildFreshness({ measuredAt, fetchedAt: "2026-12-29T04:29:00-03:00" });
  const base = buildOverview({ status: "resting", curve: buildCurve({ samples: [], peak: null }) });
  const { power, today } = view(
    { ...base, power: { ...base.power, powerKw: 0, freshness }, today: { energyKwh: 0, changeRatio: null, freshness } },
    now,
  );

  expect(power).toMatchObject({ quantity: { value: "0,00" }, tag: null });
  expect(today).toMatchObject({ title: "Hoje", quantity: { value: "0,0" }, note: { text: "Ainda sem geração hoje" } });
});

test("the peak of another day says the day", () => {
  const samples = buildSamples(360, 1080, "2026-12-28");
  const curve = buildCurve({ samples, peak: { at: "2026-12-28T12:05:00-03:00", powerKw: 4.1 } });

  expect(view(buildOverview({ curve })).power.tag?.label).toBe("Pico de 28 dez");
});

test("missing numbers are never zero", () => {
  const overview = buildOverview();
  const { power, today, month, savings, total } = view({
    ...overview,
    power: { ...overview.power, powerKw: null },
    curve: buildCurve({ samples: [], peak: null }),
    today: { ...overview.today, energyKwh: null, changeRatio: null },
    month: { ...overview.month, energyKwh: null, changeRatio: null, savings: null },
    total: { ...overview.total, energyKwh: null },
  });

  for (const { quantity } of [power, today, month, savings, total]) expect(quantity).toMatchObject({ value: "—", unit: "" });
  expect(power.tag).toBeNull();
  expect(power.curve.isEmpty).toBe(true);
  expect(today.note).toBeNull();
  expect(month.note).toBeNull();
});

test("a block that could not be updated says it on its own card", () => {
  const overview = buildOverview();
  const freshness = buildFreshness({ stale: true, staleReason: "solarman_unavailable", fetchedAt: "2026-12-29T13:41:00-03:00" });
  const { today, month, savings } = view({ ...overview, month: { ...overview.month, freshness } });

  expect(month.note).toEqual({ strong: null, text: "Dados de 13:41", panelText: "Dados de 13:41" });
  expect(savings.note?.text).toBe("Dados de 13:41");
  expect(today.note?.strong).toBe("+8%");
});

test("staleNote", () => {
  expect(staleNote(buildFreshness(), NOW)).toBeNull();
  expect(staleNote(buildFreshness({ stale: true, fetchedAt: "2026-12-28T13:41:00-03:00" }), NOW)).toBe("Dados de 28 dez, 13:41");
  expect(staleNote(buildFreshness({ stale: true, fetchedAt: null, measuredAt: null }), NOW)).toBe("Sem dados");
});

test("on coming back the next day, the numbers in memory are not of now", () => {
  const nextMorning = new Date("2026-12-30T08:00:00-03:00");
  const { power, today, month, panelSubtitle } = view(readAt("2026-12-29T13:50:00-03:00"), nextMorning, null, NOW.getTime());

  expect(power).toMatchObject({ title: "Última potência lida", tag: { label: "Última leitura", value: "29 dez, 13:50" } });
  expect(today).toMatchObject({ title: "29 dez", note: { strong: null, text: "Até as 13:50" } });
  expect(month.note?.text).toBe("Dados de 29 dez, 13:50");
  expect(panelSubtitle).toBe("Quarta, 30 de dezembro de 2026 · Atualizando");
});

test("right after midnight, the numbers are of the day and of the month that ended", () => {
  const overview = readAt("2026-12-31T23:55:00-03:00", { status: "resting" });
  const measured = buildFreshness({ measuredAt: "2026-12-31T18:42:00-03:00", fetchedAt: "2026-12-31T23:55:00-03:00" });
  const { today, month } = view(
    { ...overview, power: { ...overview.power, freshness: measured } },
    new Date("2027-01-01T00:05:00-03:00"),
  );

  expect(today).toMatchObject({ title: "31 dez", note: { strong: null, text: "Dia encerrado" } });
  expect(month).toMatchObject({ title: "Dezembro", note: { strong: "+5%", text: "que novembro", panelText: "que novembro até o dia 31" } });
});

describe("the curve on the web", () => {
  test("is of today, until now", () => {
    expect(view().power).toMatchObject({ curveTitle: "Curva de hoje", curveSubtitle: "Potência do amanhecer até agora, em kW" });
  });

  test("of another day says the day", () => {
    const nextMorning = new Date("2026-12-30T08:00:00-03:00");
    expect(view(readAt("2026-12-29T13:50:00-03:00"), nextMorning, "server_unreachable").power).toMatchObject({
      curveTitle: "Curva de 29 dez",
      curveSubtitle: "Potência ao longo do dia, em kW",
    });
  });

  test("without samples is of the current day", () => {
    const curve = buildCurve({ samples: [], peak: null });
    expect(view(buildOverview({ curve })).power.curveTitle).toBe("Curva de hoje");
  });
});

describe("a curve that could not be updated, with the power of now", () => {
  const stale = { stale: true, staleReason: "solarman_unavailable" } as const;

  test("says until when it goes, and does not call its peak the one of today", () => {
    const freshness = buildFreshness({ ...stale, fetchedAt: "2026-12-29T10:30:00-03:00" });
    const { power } = view(buildOverview({ curve: buildCurve({ freshness }) }));

    expect(power).toMatchObject({ title: "Potência agora", tag: null, caption: "Última leitura da curva: 10:30" });
    expect(power.curve.description).toContain("interrompida às");
  });

  test("never read is not a day without power", () => {
    const freshness = buildFreshness({ ...stale, measuredAt: null, fetchedAt: null });
    const { power } = view(buildOverview({ curve: buildCurve({ samples: [], peak: null, freshness }) }));

    expect(power.caption).toBe("Não consegui ler a curva.");
  });
});
