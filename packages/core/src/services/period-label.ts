import type { Period } from "@zenite/api-client";

import { formatFullDate, formatMonth, formatShortDay, readDate, shortMonthName } from "../formats/plant-time";

import { currentSelection, type PeriodSelection } from "./period-selection";

export interface PeriodLabel {
  title: string;
  /** What part of the period has already gone by. */
  range: string | null;
  previousLabel: string;
  nextLabel: string;
}

interface PeriodLimits {
  today: string;
  /** Null while it is not known. */
  firstYear: string | null;
}

const ARROWS: Record<Period, Pick<PeriodLabel, "previousLabel" | "nextLabel">> = {
  day: { previousLabel: "Dia anterior", nextLabel: "Próximo dia" },
  month: { previousLabel: "Mês anterior", nextLabel: "Próximo mês" },
  year: { previousLabel: "Ano anterior", nextLabel: "Próximo ano" },
  total: { previousLabel: "Período anterior", nextLabel: "Próximo período" },
};

/** Names the period without its data, so that it changes at once when an arrow is pressed. */
export function describeSelection(selection: PeriodSelection, limits: PeriodLimits): PeriodLabel {
  return { ...describe(selection, limits), ...ARROWS[selection.period] };
}

function describe({ period, date }: PeriodSelection, { today, firstYear }: PeriodLimits): Pick<PeriodLabel, "title" | "range"> {
  if (period === "total" || date === null) {
    return { title: "Desde a instalação", range: firstYear && join(firstYear, today.slice(0, 4)) };
  }
  const isCurrent = date === currentSelection(period, today).date;

  if (period === "day") return { title: formatFullDate(date), range: isCurrent ? "Hoje" : null };
  if (period === "year") return { title: date, range: join("jan", isCurrent ? shortMonthName(today) : "dez") };

  const lastDay = isCurrent ? today : lastDayOf(date);
  const { day } = readDate(lastDay);
  return { title: formatMonth(date), range: day === 1 ? formatShortDay(lastDay) : `1 a ${formatShortDay(lastDay)}` };
}

function lastDayOf(month: string): string {
  const { year, month: number } = readDate(month);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
}

function join(first: string, last: string): string {
  return first === last ? first : `${first} a ${last}`;
}
