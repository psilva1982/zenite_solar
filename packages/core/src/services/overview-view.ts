import type { Freshness, Overview, PowerCurve, PowerSample } from "@zenite/api-client";

import {
  formatChange,
  formatEnergy,
  formatMoney,
  formatPower,
  joinQuantity,
  type Quantity,
} from "../formats/numbers";
import {
  formatLongDay,
  formatMoment,
  formatShortDay,
  monthName,
  plantToday,
  readDate,
  readPlantTime,
} from "../formats/plant-time";
import { capitalize } from "../texts/texts";

import { buildCurveView, type CurveView } from "./curve-view";
import type { Situation } from "./situation";

export interface NoteView {
  /** Highlighted beginning, as "+8%". */
  strong: string | null;
  text: string;
  /** Longer text of the web app. */
  panelText: string;
}

export interface StatView {
  title: string;
  panelTitle: string;
  quantity: Quantity;
  note: NoteView | null;
}

export interface OverviewView {
  power: {
    title: string;
    quantity: Quantity;
    tag: { label: string; value: string; detail: string | null } | null;
    curve: CurveView;
    /** For the web app, where the curve has its own card. */
    curveTitle: string;
    curveSubtitle: string;
    caption: string | null;
  };
  today: StatView;
  month: StatView;
  savings: StatView;
  total: StatView;
  panelSubtitle: string;
}

/** From this hour on, a plant at rest is not coming back on the same day. */
const EVENING = "17:00";

export function buildOverviewView(overview: Overview, situation: Situation, now: Date): OverviewView {
  const today = plantDay(overview, now);
  const cards = { overview, situation, now, today };
  const isLive = situation.kind === "generating";

  return {
    power: buildPower(cards),
    today: buildToday(cards),
    ...buildMonth(cards),
    total: {
      title: "Total gerado",
      panelTitle: "Total gerado",
      quantity: formatEnergy(overview.total.energyKwh),
      note: keptNote(overview.total.freshness, cards) ?? note("Desde a instalação"),
    },
    panelSubtitle: `${formatLongDay(today)} · ${isLive ? "Gerando normalmente" : situation.status.title}`,
  };
}

/** Current day of the plant. The offset comes from any instant of the overview. */
export function plantDay({ power, today, month }: Overview, now: Date): string {
  const { measuredAt, fetchedAt } = power.freshness;
  return plantToday(now, measuredAt ?? fetchedAt ?? today.freshness.fetchedAt ?? month.freshness.fetchedAt ?? now.toISOString());
}

/** Shown on the card of a data block that expired and could not be updated. */
export function staleNote({ stale, fetchedAt }: Freshness, now: Date): string | null {
  if (!stale) return null;
  return fetchedAt ? `Dados de ${formatMoment(fetchedAt, now)}` : "Sem dados";
}

interface Cards {
  overview: Overview;
  situation: Situation;
  now: Date;
  today: string;
}

function note(text: string, { strong = null, panelText = text }: { strong?: string | null; panelText?: string } = {}): NoteView {
  return { strong, text, panelText };
}

/** Note of a block that is stale, or that the app kept in memory since another day. */
export function keptText(freshness: Freshness, { situation, now, today }: Omit<Cards, "overview">): string | null {
  const isOfAnotherDay = situation.outdated && dayOf(freshness.fetchedAt, today) !== today;
  return staleNote({ ...freshness, stale: freshness.stale || isOfAnotherDay }, now);
}

function keptNote(freshness: Freshness, cards: Cards): NoteView | null {
  const text = keptText(freshness, cards);
  return text === null ? null : note(text);
}

function dayOf(instant: string | null, otherwise: string): string {
  return instant ? readPlantTime(instant).date : otherwise;
}

function buildPower({ overview, situation, now, today }: Cards): OverviewView["power"] {
  const { measuredAt } = overview.power.freshness;
  const lastReading = measuredAt && { label: "Última leitura", value: formatMoment(measuredAt, now), detail: null };
  const { curve } = overview;
  const isCurveStale = curve.freshness.stale;
  const peak = isCurveStale ? null : peakTag(curve.peak, today);

  return {
    title: situation.outdated ? "Última potência lida" : "Potência agora",
    quantity: formatPower(overview.power.powerKw),
    tag: (situation.outdated ? lastReading : peak) || null,
    curve: buildCurveView(curve, { now, interrupted: situation.outdated || isCurveStale }),
    ...describeCurve(curve, situation, today),
    caption: situation.kind === "resting" ? "O inversor desliga à noite e volta a gerar ao amanhecer." : staleCurve(curve, now),
  };
}

function describeCurve({ samples, freshness }: PowerCurve, situation: Situation, today: string) {
  const day = dayOf(samples.at(-1)?.at ?? null, today);
  const isLive = situation.kind === "generating" && !freshness.stale && day === today;
  return {
    curveTitle: `Curva de ${day === today ? "hoje" : formatShortDay(day)}`,
    curveSubtitle: isLive ? "Potência do amanhecer até agora, em kW" : "Potência ao longo do dia, em kW",
  };
}

/** The power of now may come with an old curve, which Solarman delivers apart. */
function staleCurve({ freshness: { stale, fetchedAt } }: PowerCurve, now: Date): string | null {
  if (!stale) return null;
  return fetchedAt ? `Última leitura da curva: ${formatMoment(fetchedAt, now)}` : "Não consegui ler a curva.";
}

function peakTag(peak: PowerSample | null, today: string): OverviewView["power"]["tag"] {
  if (!peak) return null;
  const { date, time } = readPlantTime(peak.at);
  return {
    label: `Pico de ${date === today ? "hoje" : formatShortDay(date)}`,
    value: joinQuantity(formatPower(peak.powerKw)),
    detail: `às ${time}`,
  };
}

function buildToday(cards: Cards): StatView {
  const { energyKwh, freshness } = cards.overview.today;
  // The API computes the energy of the day when it answers. An answer of yesterday is about yesterday.
  const day = energyKwh === null ? cards.today : dayOf(freshness.fetchedAt, cards.today);
  const title = day === cards.today ? "Hoje" : formatShortDay(day);
  const isUnread = cards.situation.outdated && dayOf(cards.overview.power.freshness.measuredAt, "") !== day;

  return {
    title,
    panelTitle: title,
    quantity: formatEnergy(isUnread ? null : energyKwh),
    note: todayNote(cards, day, isUnread),
  };
}

function todayNote(cards: Cards, day: string, isUnread: boolean): NoteView | null {
  const { overview, situation, now, today } = cards;
  const { measuredAt } = overview.power.freshness;

  if (situation.outdated) {
    if (!measuredAt) return note("Sem leitura");
    return note(isUnread ? `Sem leitura desde ${formatMoment(measuredAt, now)}` : `Até as ${readPlantTime(measuredAt).time}`);
  }
  const kept = keptNote(overview.today.freshness, cards);
  if (kept) return kept;
  if (day !== today) return note("Dia encerrado");
  if (situation.kind === "resting" && measuredAt) {
    if (readPlantTime(measuredAt).date !== today) return note("Ainda sem geração hoje");
    if (clockOf(now, measuredAt) >= EVENING) return note("Dia encerrado");
  }
  const strong = formatChange(overview.today.changeRatio);
  return strong === null ? null : note("que ontem", { strong, panelText: "que ontem neste horário" });
}

/** HH:MM of `now` in the offset of `reference`. */
function clockOf(now: Date, reference: string): string {
  const { offsetMinutes } = readPlantTime(reference);
  return new Date(now.getTime() + offsetMinutes * 60_000).toISOString().slice(11, 16);
}

function buildMonth(cards: Cards): Pick<OverviewView, "month" | "savings"> {
  const { energyKwh, changeRatio, savings, tariffPerKwh, freshness } = cards.overview.month;
  const fetchedDay = dayOf(freshness.fetchedAt, cards.today);
  const isThisMonth = energyKwh === null || fetchedDay.slice(0, 7) === cards.today.slice(0, 7);
  const name = monthName(fetchedDay);
  const title = isThisMonth ? "Este mês" : capitalize(name);
  const period = isThisMonth ? "no mês" : `em ${name}`;
  const kept = keptNote(freshness, cards);
  const tariff = joinQuantity(formatMoney(tariffPerKwh, { cents: true }));

  return {
    month: { title, panelTitle: title, quantity: formatEnergy(energyKwh), note: kept ?? monthChange(changeRatio, fetchedDay) },
    savings: {
      title: `Economia ${period}`,
      panelTitle: `Economia estimada ${period}`,
      quantity: formatMoney(savings),
      note: kept ?? note(`Tarifa ${tariff}/kWh`, { panelText: `Tarifa de ${tariff}/kWh, definida em Ajustes` }),
    },
  };
}

function monthChange(ratio: number | null, lastDay: string): NoteView | null {
  const strong = formatChange(ratio);
  if (strong === null) return null;
  const { year, month, day } = readDate(lastDay);
  const previous = monthName(`${year}-${month === 1 ? 12 : month - 1}`);
  return note(`que ${previous}`, { strong, panelText: `que ${previous} até o dia ${day}` });
}
