import type { EnergyPoint, Generation, Period } from "@zenite/api-client";

import {
  formatChange,
  formatEnergy,
  formatMoney,
  formatPower,
  formatWhole,
  joinQuantity,
  type Quantity,
} from "../formats/numbers";
import {
  formatFullDate,
  formatMonth,
  formatShortDay,
  monthName,
  plantToday,
  readDate,
  readPlantTime,
  shortMonthName,
} from "../formats/plant-time";
import { capitalize, NO_VALUE } from "../texts/texts";

import { buildCurveView, type CurveView } from "./curve-view";
import { staleNote } from "./overview-view";
import { currentSelection, findFirstYear, type PeriodSelection } from "./period-selection";

export interface BarView {
  /** Beginning of the period of the bar, as "2026-12-14". */
  id: string;
  /** From 0 to 1, where 1 is the highest bar. Null without data. */
  ratio: number | null;
  tone: "best" | "current" | "normal";
  /** Number above the bar. Only the highlighted months have one, and no day, because the bars are narrow. */
  tag: string;
  description: string;
  /** What a press opens. Null when there is nothing to open. */
  target: PeriodSelection | null;
}

export interface BarChartView {
  kind: "bars";
  bars: BarView[];
  ticks: { index: number; label: string }[];
  legend: { tone: "best" | "current"; label: string }[];
  description: string;
}

export interface SummaryRowView {
  label: string;
  value: string;
  accent: boolean;
  /** Shown only by the web app. */
  panelOnly: boolean;
}

export interface TableView {
  title: string;
  columns: string[];
  /** From the most recent to the oldest. */
  rows: { label: string; cells: string[]; target: PeriodSelection | null }[];
}

export interface GenerationView {
  title: string;
  subtitle: string;
  range: string | null;
  total: Quantity;
  totalCaption: string;
  panelTotalCaption: string;
  chart: BarChartView | { kind: "curve"; curve: CurveView } | { kind: "empty" };
  summary: { title: string; rows: SummaryRowView[] };
  table: TableView | null;
  counterNote: string | null;
  staleNote: string | null;
}

export interface GenerationInput {
  generation: Generation;
  selection: PeriodSelection;
  tariffPerKwh: number | null;
  now: Date;
}

const COUNTER_NOTE = "O total vem do contador do inversor e inclui energia que não está no histórico da Solarman.";
const MIN_COUNTER_GAP_KWH = 1;
const DAYS_BETWEEN_TICKS = 7;

export function buildGenerationView(input: GenerationInput): GenerationView {
  const { generation, now } = input;
  const today = plantToday(now, generation.totalFreshness.fetchedAt ?? now.toISOString());
  const freshness = (generation.energy ?? generation.curve)?.freshness;
  const common = {
    total: formatEnergy(generation.totalKwh),
    staleNote: (freshness && staleNote(freshness, now)) ?? staleNote(generation.totalFreshness, now),
  };
  return { ...common, ...(generation.period === "day" ? buildDay(input, today) : buildBars(input, generation.period, today)) };
}

type PeriodPart = Omit<GenerationView, "total" | "staleNote">;

function buildDay({ generation, selection, now }: GenerationInput, today: string): PeriodPart {
  const { curve, previousTotalKwh, savings } = generation;
  const date = selection.date ?? generation.date;
  const peak = curve?.peak;

  return {
    title: formatFullDate(date),
    subtitle: "Potência ao longo do dia",
    range: date === today ? "Hoje" : null,
    totalCaption: "no dia",
    panelTotalCaption: "no dia",
    chart: curve?.samples.length ? { kind: "curve", curve: buildCurveView(curve, { now, interrupted: false }) } : { kind: "empty" },
    summary: {
      title: "Resumo do dia",
      rows: [
        row("Pico", peak ? `${joinQuantity(formatPower(peak.powerKw))} · ${readPlantTime(peak.at).time}` : NO_VALUE),
        row("Dia anterior", joinQuantity(formatEnergy(previousTotalKwh))),
        savingsRow(savings),
      ],
    },
    table: null,
    counterNote: null,
  };
}

type BarPeriod = Exclude<Period, "day">;

/** One bar of the period, with or without data. */
interface Item {
  start: string;
  energyKwh: number | null;
  isCurrent: boolean;
  isFuture: boolean;
  target: PeriodSelection;
}

/** What changes between the bars of days, months and years. */
interface Wording {
  /** Period that a bar opens. */
  unit: Exclude<Period, "total">;
  name: string;
  plural: string;
  frequency: string;
  current: string;
  /** "14 dez", "janeiro", "2025". */
  label(start: string): string;
  tick(start: string): string;
  caption: string;
}

const wordings: Record<BarPeriod, Wording> = {
  month: {
    unit: "day",
    name: "dia",
    plural: "dias",
    frequency: "diária",
    current: "Hoje",
    label: formatShortDay,
    tick: (start) => String(readDate(start).day),
    caption: "no mês",
  },
  year: {
    unit: "month",
    name: "mês",
    plural: "meses",
    frequency: "mensal",
    current: "Este mês",
    label: monthName,
    tick: shortMonthName,
    caption: "no ano",
  },
  total: {
    unit: "year",
    name: "ano",
    plural: "anos",
    frequency: "anual",
    current: "Este ano",
    label: (start) => start.slice(0, 4),
    tick: (start) => start.slice(0, 4),
    caption: "no total",
  },
};

function buildBars({ generation, selection, tariffPerKwh }: GenerationInput, period: BarPeriod, today: string): PeriodPart {
  const wording = wordings[period];
  const date = selection.date ?? generation.date;
  const items = listItems(generation, period, date, today);
  const isEmpty = items.every(({ energyKwh }) => energyKwh === null);
  const isCurrentPeriod = items.some(({ isCurrent }) => isCurrent);

  return {
    ...describePeriod(period, date, items, isCurrentPeriod),
    totalCaption: wording.caption,
    panelTotalCaption:
      period === "month" && isCurrentPeriod ? `${wording.caption}, até o dia ${readDate(today).day}` : wording.caption,
    chart: isEmpty ? { kind: "empty" } : buildBarChart(generation, period, date, items),
    summary: buildSummary(generation, period, date),
    table: isEmpty ? null : buildTable(generation, period, items, tariffPerKwh),
    counterNote: period === "total" && hasCounterGap(generation, items) ? COUNTER_NOTE : null,
  };
}

/** Every day of the month, every month of the year, or every year since the first generation. */
function listItems(generation: Generation, period: BarPeriod, date: string, today: string): Item[] {
  const { unit } = wordings[period];
  const points = new Map(generation.energy?.items.map(({ start, energyKwh }) => [start, energyKwh]));
  const current = currentSelection(unit, today).date ?? "";

  return listStarts(generation, period, date, today).map((start) => {
    const id = start.slice(0, current.length);
    return {
      start,
      energyKwh: id > current ? null : (points.get(start) ?? null),
      isCurrent: id === current,
      isFuture: id > current,
      target: { period: unit, date: id },
    };
  });
}

function listStarts(generation: Generation, period: BarPeriod, date: string, today: string): string[] {
  const { year, month } = readDate(date);
  if (period === "month") {
    const days = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return sequence(1, days).map((day) => `${date.slice(0, 7)}-${pad(day)}`);
  }
  if (period === "year") return sequence(1, 12).map((item) => `${date.slice(0, 4)}-${pad(item)}-01`);

  const currentYear = readDate(today).year;
  const firstYear = Number(findFirstYear(generation) ?? currentYear);
  return sequence(firstYear, currentYear).map((item) => `${item}-01-01`);
}

function sequence(first: number, last: number): number[] {
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, index) => first + index);
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function describePeriod(
  period: BarPeriod,
  date: string,
  items: Item[],
  isCurrentPeriod: boolean,
): Pick<GenerationView, "title" | "subtitle" | "range"> {
  const first = items[0]?.start ?? date;
  const last = (isCurrentPeriod ? items.find(({ isCurrent }) => isCurrent) : items.at(-1))?.start ?? date;
  const { year } = readDate(date);

  switch (period) {
    case "month":
      return {
        title: formatMonth(date),
        subtitle: `Geração por dia em ${monthName(date)} de ${year}`,
        range: first === last ? formatShortDay(first) : `${readDate(first).day} a ${formatShortDay(last)}`,
      };
    case "year":
      return { title: String(year), subtitle: `Energia gerada por mês em ${year}`, range: join(shortMonthName(first), shortMonthName(last)) };
    case "total":
      return { title: "Desde a instalação", subtitle: "Energia gerada por ano", range: join(first.slice(0, 4), last.slice(0, 4)) };
  }
}

function join(first: string, last: string): string {
  return first === last ? first : `${first} a ${last}`;
}

function buildBarChart({ best }: Generation, period: BarPeriod, date: string, items: Item[]): BarChartView {
  const wording = wordings[period];
  const highest = Math.max(0, ...items.map(({ energyKwh }) => energyKwh ?? 0));
  const current = items.find(({ isCurrent, energyKwh }) => isCurrent && energyKwh !== null);
  const isBestCurrent = current !== undefined && current.start === best?.start;

  const bars = items.map((item): BarView => {
    const { start, energyKwh, target } = item;
    const tone = item.isCurrent ? "current" : start === best?.start ? "best" : "normal";
    const hasTag = period === "total" || (period === "year" && tone !== "normal");
    return {
      id: start,
      ratio: energyKwh === null ? null : highest === 0 ? 0 : energyKwh / highest,
      tone,
      tag: hasTag && energyKwh !== null ? formatWhole(energyKwh) : "",
      description: `${wording.label(start)}: ${describeEnergy(item)}`,
      target: energyKwh === null ? null : target,
    };
  });

  const legend: BarChartView["legend"] = [];
  if (best && !isBestCurrent) legend.push({ tone: "best", label: `Melhor ${wording.name}` });
  if (current) legend.push({ tone: "current", label: isBestCurrent ? `${wording.current}, melhor ${wording.name}` : wording.current });

  const when = { month: ` em ${monthName(date)} de ${readDate(date).year}`, year: ` em ${readDate(date).year}`, total: "" }[period];
  const description = [
    `Barras de geração ${wording.frequency}${when}`,
    best && `melhor ${wording.name} ${wording.label(best.start)} com ${joinQuantity(formatEnergy(best.energyKwh))}`,
    current && `${wording.current.toLowerCase()} ${joinQuantity(formatEnergy(current.energyKwh))}`,
  ];

  const step = period === "month" ? DAYS_BETWEEN_TICKS : 1;
  const ticks = items.map(({ start }, index) => ({ index, label: wording.tick(start) })).filter(({ index }) => index % step === 0);

  return { kind: "bars", bars, ticks, legend, description: description.filter(Boolean).join("; ") };
}

function describeEnergy({ energyKwh, isFuture }: Item): string {
  if (isFuture) return "ainda não chegou";
  return energyKwh === null ? "sem dados" : joinQuantity(formatEnergy(energyKwh));
}

function buildSummary(generation: Generation, period: BarPeriod, date: string): GenerationView["summary"] {
  const { name, label } = wordings[period];
  const { averageKwh, best, worst, previousTotalKwh, savings } = generation;
  const energyOf = (point: EnergyPoint | null) =>
    point ? `${joinQuantity(formatEnergy(point.energyKwh))} · ${label(point.start)}` : NO_VALUE;

  const rows = [
    row(`Média por ${name}`, joinQuantity(formatEnergy(averageKwh))),
    row(`Melhor ${name}`, energyOf(best)),
    row(`Pior ${name}`, energyOf(worst)),
  ];
  if (period !== "total") {
    const { year, month } = readDate(date);
    const previous = period === "year" ? String(year - 1) : capitalize(monthName(`${year}-${month === 1 ? 12 : month - 1}`));
    rows.push({ ...row(`${previous} inteiro`, joinQuantity(formatEnergy(previousTotalKwh))), panelOnly: true });
  }
  rows.push(savingsRow(savings));

  return { title: { month: "Resumo do mês", year: "Resumo do ano", total: "Resumo desde a instalação" }[period], rows };
}

function row(label: string, value: string): SummaryRowView {
  return { label, value, accent: false, panelOnly: false };
}

function savingsRow(savings: number | null): SummaryRowView {
  return { ...row("Economia estimada", joinQuantity(formatMoney(savings))), accent: true };
}

function buildTable({ averageKwh }: Generation, period: BarPeriod, items: Item[], tariffPerKwh: number | null): TableView {
  const { name, plural, current, label } = wordings[period];
  const isCurrentPeriod = items.some(({ isCurrent }) => isCurrent);

  const rows = items
    .filter(({ isFuture }) => !isFuture)
    .reverse()
    .map(({ start, energyKwh, isCurrent, target }) => {
      const change = energyKwh === null || !averageKwh ? null : formatChange(energyKwh / averageKwh - 1);
      const savings = energyKwh === null || tariffPerKwh === null ? null : energyKwh * tariffPerKwh;
      return {
        label: isCurrent ? `${current}, ${label(start)}` : capitalize(label(start)),
        cells: [
          joinQuantity(formatEnergy(energyKwh)),
          change ?? NO_VALUE,
          joinQuantity(formatMoney(savings, { cents: period === "month" })),
        ],
        target: energyKwh === null ? null : target,
      };
    });

  return {
    title: isCurrentPeriod && period !== "total" ? `Últimos ${plural}` : capitalize(plural),
    columns: [capitalize(name), "Geração", "Em relação à média", "Economia"],
    rows,
  };
}

function hasCounterGap({ totalKwh }: Generation, items: Item[]): boolean {
  const sum = items.reduce((total, { energyKwh }) => total + (energyKwh ?? 0), 0);
  return totalKwh !== null && totalKwh - sum >= MIN_COUNTER_GAP_KWH;
}
