import { capitalize, MONTHS, WEEKDAYS } from "../texts/texts";

/**
 * The API sends instants with the offset of the plant. Everything here reads that offset, so a device in another
 * time zone shows the same clock.
 */
export interface PlantTime {
  /** YYYY-MM-DD */
  date: string;
  /** HH:MM */
  time: string;
  epochMs: number;
  offsetMinutes: number;
}

const INSTANT = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(?:Z|([+-])(\d{2}):(\d{2}))$/;
const MINUTE_MS = 60_000;

export function readPlantTime(iso: string): PlantTime {
  const [, date, time, sign, hours, minutes] = INSTANT.exec(iso) ?? [];
  const epochMs = Date.parse(iso);
  if (!date || !time || Number.isNaN(epochMs)) throw new RangeError(`not an instant: ${iso}`);

  const offset = sign ? Number(hours) * 60 + Number(minutes) : 0;
  return { date, time, epochMs, offsetMinutes: sign === "-" ? -offset : offset };
}

/** Day of `now` in the offset of `reference`. */
export function plantToday(now: Date, reference: string): string {
  const { offsetMinutes } = readPlantTime(reference);
  return new Date(now.getTime() + offsetMinutes * MINUTE_MS).toISOString().slice(0, 10);
}

/** Day of `now` in the time zone of the device. */
export function formatDeviceDay(now: Date): string {
  return new Date(now.getTime() - now.getTimezoneOffset() * MINUTE_MS).toISOString().slice(0, 10);
}

/** "13:41", or "28 dez, 13:41" on another day. */
export function formatMoment(iso: string, now: Date): string {
  const { date, time } = readPlantTime(iso);
  return date === plantToday(now, iso) ? time : `${formatShortDay(date)}, ${time}`;
}

/** Parts of a YYYY, YYYY-MM or YYYY-MM-DD date. */
export function readDate(date: string): { year: number; month: number; day: number } {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  return { year, month, day };
}

export function monthName(date: string): string {
  return MONTHS[readDate(date).month - 1] ?? "";
}

export function shortMonthName(date: string): string {
  return monthName(date).slice(0, 3);
}

/** "14 dez" */
export function formatShortDay(date: string): string {
  return `${readDate(date).day} ${shortMonthName(date)}`;
}

/** "29 de dezembro de 2026" */
export function formatFullDate(date: string): string {
  const { year, day } = readDate(date);
  return `${day} de ${monthName(date)} de ${year}`;
}

/** "Terça, 29 de dezembro de 2026" */
export function formatLongDay(date: string): string {
  const weekday = WEEKDAYS[new Date(`${date}T00:00:00Z`).getUTCDay()] ?? "";
  return `${weekday}, ${formatFullDate(date)}`;
}

/** "Dezembro de 2026" */
export function formatMonth(date: string): string {
  return `${capitalize(monthName(date))} de ${readDate(date).year}`;
}
