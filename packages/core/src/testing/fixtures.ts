import type {
  Alerts,
  CreatedSession,
  EnergyPoint,
  Freshness,
  Generation,
  Inverter,
  Overview,
  Period,
  PowerCurve,
  PowerSample,
  Session,
  Settings,
} from "@zenite/api-client";

/** The moment of the design: Tuesday, three minutes after the last reading. */
export const NOW = new Date("2026-12-29T13:53:00-03:00");
export const MEASURED_AT = "2026-12-29T13:50:00-03:00";

export function buildFreshness(overrides: Partial<Freshness> = {}): Freshness {
  return { measuredAt: MEASURED_AT, fetchedAt: "2026-12-29T13:52:00-03:00", stale: false, staleReason: null, ...overrides };
}

const pad = (value: number) => String(value).padStart(2, "0");

/** Instant of the plant, from the minutes since midnight. */
export function plantInstant(minutes: number, date = "2026-12-29"): string {
  return `${date}T${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}:00-03:00`;
}

const PEAK: PowerSample = { at: plantInstant(12 * 60 + 5), powerKw: 4.1 };

/** One sample every 5 minutes, rising from 06:00 to the peak at 12:05 and falling after it. */
export function buildSamples(from = 6 * 60, to = 13 * 60 + 50, date = "2026-12-29"): PowerSample[] {
  const samples: PowerSample[] = [];
  for (let minutes = from; minutes <= to; minutes += 5) {
    const distance = Math.abs(minutes - 725) / 365;
    const powerKw = minutes === 725 ? 4.1 : Math.max(0, Number((4 * (1 - distance ** 2)).toFixed(2)));
    samples.push({ at: plantInstant(minutes, date), powerKw });
  }
  const last = samples.at(-1);
  if (last && to === 13 * 60 + 50) last.powerKw = 3.42;
  return samples;
}

export function buildCurve(overrides: Partial<PowerCurve> = {}): PowerCurve {
  return { samples: buildSamples(), peak: PEAK, freshness: buildFreshness(), ...overrides };
}

export function buildOverview(overrides: Partial<Overview> = {}): Overview {
  return {
    status: "generating",
    plant: { name: "Casa", capacityKwp: 5.5, inverterName: "Bedin Solar on-grid" },
    power: { powerKw: 3.42, collectorState: "online", freshness: buildFreshness() },
    curve: buildCurve(),
    today: { energyKwh: 18.6, changeRatio: 0.08, freshness: buildFreshness() },
    month: { energyKwh: 512, changeRatio: 0.05, savings: 486, tariffPerKwh: 0.95, freshness: buildFreshness() },
    total: { energyKwh: 14_300, freshness: buildFreshness() },
    ...overrides,
  };
}

const DAYS = [
  14.2, 21.3, 19.8, 16.4, 20.1, 18.7, 15.2, 12.9, 6.2, 17.5, 22.4, 21.9, 20.6, 23.8, 19.4, 18.1, 17.7, 21.2, 22.8, 16.9,
  15.6, 19.9, 21.5, 20.3, 19.1, 10.4, 14.1, 12.3, 18.6,
];
const MONTHS = [610, 540, 520, 430, 380, 340, 365, 420, 455, 520, 560, 512];

const dayPoints: EnergyPoint[] = Array.from({ length: 31 }, (_, index) => ({
  start: `2026-12-${pad(index + 1)}`,
  energyKwh: DAYS[index] ?? null,
}));
const monthPoints: EnergyPoint[] = MONTHS.map((energyKwh, index) => ({ start: `2026-${pad(index + 1)}-01`, energyKwh }));
const yearPoints: EnergyPoint[] = [
  { start: "2024-01-01", energyKwh: 2760 },
  { start: "2025-01-01", energyKwh: 5888 },
  { start: "2026-01-01", energyKwh: 5652 },
];

const generations: Record<Period, Generation> = {
  day: {
    period: "day",
    date: "2026-12-29",
    energy: null,
    curve: buildCurve(),
    totalKwh: 18.6,
    totalFreshness: buildFreshness(),
    averageKwh: null,
    best: null,
    worst: null,
    previousTotalKwh: 12.3,
    savings: 17.67,
  },
  month: {
    period: "month",
    date: "2026-12-01",
    energy: { items: dayPoints, freshness: buildFreshness() },
    curve: null,
    totalKwh: 512,
    totalFreshness: buildFreshness(),
    averageKwh: 17.7,
    best: { start: "2026-12-14", energyKwh: 23.8 },
    worst: { start: "2026-12-09", energyKwh: 6.2 },
    previousTotalKwh: 560,
    savings: 486.4,
  },
  year: {
    period: "year",
    date: "2026-01-01",
    energy: { items: monthPoints, freshness: buildFreshness() },
    curve: null,
    totalKwh: 5652,
    totalFreshness: buildFreshness(),
    averageKwh: 471,
    best: { start: "2026-01-01", energyKwh: 610 },
    worst: { start: "2026-06-01", energyKwh: 340 },
    previousTotalKwh: 5888,
    savings: 5369.4,
  },
  total: {
    period: "total",
    date: "2024-01-01",
    energy: { items: yearPoints, freshness: buildFreshness() },
    curve: null,
    totalKwh: 14_300,
    totalFreshness: buildFreshness(),
    averageKwh: 4766.7,
    best: { start: "2025-01-01", energyKwh: 5888 },
    worst: { start: "2024-01-01", energyKwh: 2760 },
    previousTotalKwh: null,
    savings: 13_585,
  },
};

export function buildGeneration(period: Period, overrides: Partial<Generation> = {}): Generation {
  return { ...generations[period], ...overrides };
}

/** The month before the one of the other fixtures. */
export function buildNovember(): Generation {
  const items = dayPoints.slice(0, 30).map(({ start, energyKwh }) => ({ start: start.replace("2026-12", "2026-11"), energyKwh }));
  return buildGeneration("month", {
    date: "2026-11-01",
    energy: { items, freshness: buildFreshness() },
    totalKwh: 560,
    best: { start: "2026-11-14", energyKwh: 23.8 },
    worst: { start: "2026-11-09", energyKwh: 6.2 },
  });
}

export function buildInverter(overrides: Partial<Inverter> = {}): Inverter {
  return {
    status: "generating",
    serialNumber: "0000000000",
    inverterState: "online",
    collectorState: "online",
    strings: [
      { name: "DC1", voltage: 312, current: 5.7, powerKw: 1.78 },
      { name: "DC2", voltage: 310, current: 5.6, powerKw: 1.74 },
    ],
    ac: { voltage: 221, current: 15.5, powerKw: 3.42, frequencyHz: 60 },
    temperatureC: 46,
    freshness: buildFreshness(),
    ...overrides,
  };
}

export function buildAlerts(overrides: Partial<Alerts> = {}): Alerts {
  return {
    month: "2026-12",
    available: true,
    items: [
      { name: "Collector offline", level: "warning", startedAt: "2026-12-23T14:10:00-03:00", endedAt: "2026-12-23T14:35:00-03:00" },
      { name: "Grid overvoltage", level: "warning", startedAt: "2026-12-11T13:32:00-03:00", endedAt: "2026-12-11T13:36:00-03:00" },
      { name: "Collector offline", level: "warning", startedAt: "2026-12-02T09:05:00-03:00", endedAt: "2026-12-02T10:17:00-03:00" },
    ],
    freshness: buildFreshness(),
    ...overrides,
  };
}

export function buildSettings(overrides: Partial<Settings> = {}): Settings {
  return { tariffPerKwh: 0.95, refreshIntervalMinutes: 5, estimatedDailyCalls: 494, ...overrides };
}

export function buildSession(overrides: Partial<Session> = {}): Session {
  return { email: "me@example.com", expiresAt: "2027-02-19T13:53:00-03:00", ...overrides };
}

export function buildCreatedSession(overrides: Partial<CreatedSession> = {}): CreatedSession {
  return { token: null, expiresAt: "2027-02-27T13:53:00-03:00", ...overrides };
}
