import type { Generation } from "@zenite/api-client";

import { joinQuantity } from "../formats/numbers";
import { buildCurve, buildFreshness, buildGeneration, NOW } from "../testing/fixtures";

import { buildGenerationView, type GenerationView } from "./generation-view";
import type { PeriodSelection } from "./period-selection";

const selections = {
  day: { period: "day", date: "2026-12-29" },
  month: { period: "month", date: "2026-12" },
  year: { period: "year", date: "2026" },
  total: { period: "total", date: null },
} satisfies Record<string, PeriodSelection>;

const view = (generation: Generation, selection: PeriodSelection = selections[generation.period], tariffPerKwh: number | null = 0.95) =>
  buildGenerationView({ generation, selection, tariffPerKwh, isKept: false, now: NOW });

const bars = ({ chart }: GenerationView) => {
  if (chart.kind !== "bars") throw new Error(`expected bars, got ${chart.kind}`);
  return chart;
};
const rows = ({ summary }: GenerationView) => summary.rows.map(({ label, value }) => [label, value]);

describe("month", () => {
  const month = view(buildGeneration("month"));

  test("titles and total", () => {
    expect(month).toMatchObject({
      subtitle: "Geração por dia em dezembro de 2026",
      totalCaption: "no mês",
      panelTotalCaption: "no mês, até o dia 29",
      counterNote: null,
      staleNote: null,
    });
    expect(joinQuantity(month.total)).toBe("512 kWh");
  });

  test("bars", () => {
    const chart = bars(month);

    expect(chart.bars).toHaveLength(31);
    expect(chart.bars[13]).toEqual({
      id: "2026-12-14",
      ratio: 1,
      tone: "best",
      tag: "",
      description: "14 dez: 23,8 kWh",
      target: { period: "day", date: "2026-12-14" },
    });
    expect(chart.bars[28]).toMatchObject({ tone: "current", description: "29 dez: 18,6 kWh" });
    expect(chart.bars[27]?.ratio).toBeCloseTo(12.3 / 23.8, 5);
    expect(chart.bars[29]).toMatchObject({ ratio: null, target: null, description: "30 dez: ainda não chegou" });
    expect(chart.legend).toEqual([
      { tone: "best", label: "Melhor dia" },
      { tone: "current", label: "Hoje" },
    ]);
    expect(chart.ticks).toEqual([0, 7, 14, 21, 28].map((index) => ({ index, label: String(index + 1) })));
    expect(chart.description).toBe("Barras de geração diária em dezembro de 2026; melhor dia 14 dez com 23,8 kWh; hoje 18,6 kWh");
  });

  test("a past day without data is not a zero", () => {
    const generation = buildGeneration("month");
    const items = generation.energy?.items.map((item) => (item.start === "2026-12-03" ? { ...item, energyKwh: null } : item)) ?? [];
    const { bars: list } = bars(view({ ...generation, energy: { items, freshness: buildFreshness() } }));

    expect(list[2]).toMatchObject({ ratio: null, target: null, description: "3 dez: sem dados" });
  });

  test("today being the best day has one color and one legend", () => {
    const chart = bars(view(buildGeneration("month", { best: { start: "2026-12-29", energyKwh: 18.6 } })));

    expect(chart.bars[28]?.tone).toBe("current");
    expect(chart.legend).toEqual([{ tone: "current", label: "Hoje, melhor dia" }]);
  });

  test("a past month has no today", () => {
    const items = [{ start: "2026-11-01", energyKwh: 18 }, { start: "2026-11-02", energyKwh: 20 }];
    const past = view(
      buildGeneration("month", { date: "2026-11-01", energy: { items, freshness: buildFreshness() }, best: items[1] ?? null }),
      { period: "month", date: "2026-11" },
    );

    expect(past).toMatchObject({ panelTotalCaption: "no mês" });
    expect(bars(past).legend).toEqual([{ tone: "best", label: "Melhor dia" }]);
    expect(past.table?.title).toBe("Dias");
  });

  test("summary", () => {
    expect(month.summary.title).toBe("Resumo do mês");
    expect(rows(month)).toEqual([
      ["Média por dia", "17,7 kWh"],
      ["Melhor dia", "23,8 kWh · 14 dez"],
      ["Pior dia", "6,2 kWh · 9 dez"],
      ["Novembro inteiro", "560 kWh"],
      ["Economia estimada", "R$ 486"],
    ]);
    expect(month.summary.rows.map(({ panelOnly }) => panelOnly)).toEqual([false, false, false, true, false]);
    expect(month.summary.rows.map(({ accent }) => accent)).toEqual([false, false, false, false, true]);
  });

  test("table, from the most recent day", () => {
    expect(month.table).toMatchObject({ title: "Últimos dias", columns: ["Dia", "Geração", "Em relação à média", "Economia"] });
    expect(month.table?.rows).toHaveLength(29);
    expect(month.table?.rows[0]).toEqual({
      label: "Hoje, 29 dez",
      cells: ["18,6 kWh", "+5%", "R$ 17,67"],
      target: { period: "day", date: "2026-12-29" },
    });
    expect(month.table?.rows[1]).toMatchObject({ label: "28 dez", cells: ["12,3 kWh", "−31%", "R$ 11,69"] });
  });

  test("without the tariff, the savings of the rows are unknown", () => {
    expect(view(buildGeneration("month"), selections.month, null).table?.rows[0]?.cells[2]).toBe("—");
  });
});

describe("year", () => {
  const year = view(buildGeneration("year"));

  test("titles, bars and summary", () => {
    expect(year).toMatchObject({
      subtitle: "Energia gerada por mês em 2026",
      totalCaption: "no ano",
    });
    expect(bars(year).bars).toHaveLength(12);
    expect(bars(year).bars[0]).toMatchObject({ tone: "best", description: "janeiro: 610 kWh", target: { period: "month", date: "2026-01" } });
    expect(bars(year).bars[11]).toMatchObject({ tone: "current", tag: "512", target: { period: "month", date: "2026-12" } });
    expect(bars(year).bars.map(({ tag }) => tag).join(",")).toBe("610,,,,,,,,,,,512");
    expect(bars(year).legend).toEqual([{ tone: "best", label: "Melhor mês" }, { tone: "current", label: "Este mês" }]);
    expect(bars(year).ticks.map(({ label }) => label).join(" ")).toBe("jan fev mar abr mai jun jul ago set out nov dez");
    expect(rows(year)).toEqual([
      ["Média por mês", "471 kWh"],
      ["Melhor mês", "610 kWh · janeiro"],
      ["Pior mês", "340 kWh · junho"],
      ["2025 inteiro", "5.888 kWh"],
      ["Economia estimada", "R$ 5.369"],
    ]);
    expect(year.table).toMatchObject({ title: "Últimos meses", columns: ["Mês", "Geração", "Em relação à média", "Economia"] });
    expect(year.table?.rows[0]?.label).toBe("Este mês, dezembro");
  });
});

describe("total", () => {
  const total = view(buildGeneration("total"));

  test("titles, bars and summary", () => {
    expect(total).toMatchObject({
      subtitle: "Energia gerada por ano",
      totalCaption: "no total",
      counterNote: null,
    });
    expect(bars(total).bars[1]).toMatchObject({ tone: "best", description: "2025: 5.888 kWh", target: { period: "year", date: "2025" } });
    expect(bars(total).bars.map(({ tag }) => tag)).toEqual(["2.760", "5.888", "5.652"]);
    expect(bars(total).legend).toEqual([{ tone: "best", label: "Melhor ano" }, { tone: "current", label: "Este ano" }]);
    expect(rows(total)).toEqual([
      ["Média por ano", "4.767 kWh"],
      ["Melhor ano", "5.888 kWh · 2025"],
      ["Pior ano", "2.760 kWh · 2024"],
      ["Economia estimada", "R$ 13.585"],
    ]);
    expect(total.table?.rows[0]?.label).toBe("Este ano, 2026");
  });

  test.each([
    [14_301, true],
    [14_300.9, false],
  ])("explains a total of %p kWh over bars that add up to 14.300: %p", (totalKwh, isExplained) => {
    const { counterNote } = view(buildGeneration("total", { totalKwh }));

    expect(counterNote).toBe(
      isExplained ? "O total vem do contador do inversor e inclui energia que não está no histórico da Solarman." : null,
    );
  });
});

describe("day", () => {
  test("has a curve, its own summary and no table", () => {
    const day = view(buildGeneration("day"));

    expect(day).toMatchObject({ subtitle: "Potência ao longo do dia", totalCaption: "no dia", table: null });
    expect(day.chart.kind).toBe("curve");
    expect(rows(day)).toEqual([
      ["Pico", "4,10 kW · 12:05"],
      ["Dia anterior", "12,3 kWh"],
      ["Economia estimada", "R$ 18"],
    ]);
  });

  test("the curve has its own freshness", () => {
    const freshness = buildFreshness({ stale: true, fetchedAt: "2026-12-29T13:41:00-03:00" });

    expect(view(buildGeneration("day", { curve: buildCurve({ freshness }) })).staleNote).toBe("Dados de 13:41");
  });
});

test("nothing to show", () => {
  const nothing = { totalKwh: null, averageKwh: null, best: null, worst: null, previousTotalKwh: null, savings: null };
  const items = [{ start: "2023-01-01", energyKwh: null }];
  const month = view(buildGeneration("month", { ...nothing, energy: { items, freshness: buildFreshness() } }));
  const day = view(buildGeneration("day", { ...nothing, curve: buildCurve({ samples: [], peak: null }) }));

  for (const empty of [month, day]) {
    expect(empty.chart.kind).toBe("empty");
    expect(joinQuantity(empty.total)).toBe("—");
    for (const [, value] of rows(empty)) expect(value).toBe("—");
  }
});

test("says when the data could not be updated", () => {
  const freshness = buildFreshness({ stale: true, fetchedAt: "2026-12-29T13:41:00-03:00" });
  const { items } = buildGeneration("month").energy ?? { items: [] };

  expect(view(buildGeneration("month", { energy: { items, freshness } })).staleNote).toBe("Dados de 13:41");
  expect(view(buildGeneration("month", { totalFreshness: freshness })).staleNote).toBe("Dados de 13:41");
});

describe("data kept in memory", () => {
  const kept = (fetchedAt: string, now: string) => {
    const freshness = buildFreshness({ fetchedAt });
    const generation = buildGeneration("month", { totalFreshness: freshness, energy: { items: [], freshness } });
    return buildGenerationView({ generation, selection: selections.month, tariffPerKwh: 0.95, isKept: true, now: new Date(now) });
  };

  test("says when it was read, also when its period has just ended", () => {
    expect(kept("2026-12-29T13:52:00-03:00", "2026-12-29T14:30:00-03:00").staleNote).toBe("Dados de 13:52");
    expect(kept("2026-12-31T13:52:00-03:00", "2027-01-01T08:00:00-03:00").staleNote).toBe("Dados de 31 dez, 13:52");
  });

  test("of a period that was already over does not change", () => {
    expect(kept("2027-01-02T13:52:00-03:00", "2027-01-03T08:00:00-03:00").staleNote).toBeNull();
  });
});
