import type { PowerCurve, PowerSample } from "@zenite/api-client";

import { formatPower, joinQuantity } from "../formats/numbers";
import { formatShortDay, plantToday, readPlantTime } from "../formats/plant-time";

export interface CurvePoint {
  /** From 0 to 1, left to right. */
  x: number;
  /** From 0 to 1, bottom to top. */
  y: number;
}

export interface CurveView {
  /** Day of the readings, in the plant, as "2026-12-29". Empty without readings. */
  day: string;
  /** Parts of the line. A silent collector starts a new one. */
  segments: CurvePoint[][];
  last: CurvePoint | null;
  ticks: { x: number; label: string }[];
  /** For a screen reader. */
  description: string;
  isEmpty: boolean;
}

const HOUR = 60;
const FIRST_HOUR = 6;
const LAST_HOUR = 18;
const TICK_HOURS = 3;
/** The collector sends a reading every 5 minutes. Beyond this, nobody knows what happened in between. */
const MAX_GAP_MS = 30 * 60_000;
const HEADROOM = 1.15;
const MIN_TOP_KW = 1;

interface CurveContext {
  now: Date;
  /** True when the readings stopped before now. */
  interrupted: boolean;
}

export function buildCurveView(curve: PowerCurve, context: CurveContext): CurveView {
  const samples = curve.samples.map((sample) => ({ ...sample, minutes: minutesOfDay(sample.at), epochMs: Date.parse(sample.at) }));
  const first = samples[0];
  const latest = samples.at(-1);

  const start = Math.min(FIRST_HOUR, Math.floor((first?.minutes ?? Infinity) / HOUR));
  const end = Math.max(LAST_HOUR, Math.ceil((latest?.minutes ?? 0) / HOUR));
  const xOf = (minutes: number) => (minutes / HOUR - start) / (end - start);
  const top = Math.max(MIN_TOP_KW, HEADROOM * Math.max(0, ...samples.map(({ powerKw }) => powerKw)));

  const segments: CurvePoint[][] = [];
  let previousMs = -Infinity;
  for (const { minutes, epochMs, powerKw } of samples) {
    if (epochMs - previousMs > MAX_GAP_MS) segments.push([]);
    segments.at(-1)?.push({ x: xOf(minutes), y: powerKw / top });
    previousMs = epochMs;
  }

  return {
    day: latest ? readPlantTime(latest.at).date : "",
    segments,
    last: segments.at(-1)?.at(-1) ?? null,
    ticks: hourTicks(start, end).map((hour) => ({ x: xOf(hour * HOUR), label: `${String(hour).padStart(2, "0")}h` })),
    description: latest ? describe(latest, curve.peak, context) : "Curva de potência sem dados",
    isEmpty: samples.length === 0,
  };
}

function minutesOfDay(instant: string): number {
  const [hours = 0, minutes = 0] = readPlantTime(instant).time.split(":").map(Number);
  return hours * HOUR + minutes;
}

function hourTicks(start: number, end: number): number[] {
  const first = Math.ceil(start / TICK_HOURS) * TICK_HOURS;
  return Array.from({ length: Math.floor((end - first) / TICK_HOURS) + 1 }, (_, index) => first + index * TICK_HOURS);
}

function describe(latest: PowerSample, peak: PowerSample | null, { now, interrupted }: CurveContext): string {
  const { date, time, epochMs } = readPlantTime(latest.at);
  const isToday = date === plantToday(now, latest.at);
  const title = `Curva de potência de ${isToday ? "hoje" : formatShortDay(date)}`;
  const power = joinQuantity(formatPower(latest.powerKw));

  if (interrupted) return `${title} interrompida às ${time}, com ${power} na última leitura`;

  const isLive = isToday && now.getTime() - epochMs <= MAX_GAP_MS;
  const parts = [
    peak && `pico de ${joinQuantity(formatPower(peak.powerKw))} às ${readPlantTime(peak.at).time}`,
    isLive && `${power} agora`,
  ].filter(Boolean);
  return parts.length > 0 ? `${title}: ${parts.join(", ")}` : title;
}
