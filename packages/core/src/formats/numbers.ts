import { NO_VALUE } from "../texts/texts";

export interface Quantity {
  value: string;
  unit: string;
  /** True for money, written as "R$ 486". */
  unitFirst?: boolean;
}

const NO_QUANTITY: Quantity = { value: NO_VALUE, unit: "" };
const MINUTE_MS = 60_000;
const HOUR_MIN = 60;
const DAY_MIN = 24 * HOUR_MIN;

const formatters = new Map<string, Intl.NumberFormat>();

function formatNumber(value: number, decimals: number, maxDecimals = decimals): string {
  const key = `${decimals}-${maxDecimals}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat("pt-BR", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: maxDecimals,
      useGrouping: "always",
    });
    formatters.set(key, formatter);
  }
  return formatter.format(value);
}

function measure(value: number | null, unit: string, decimals: number): Quantity {
  return value === null ? NO_QUANTITY : { value: formatNumber(value, decimals), unit };
}

export const formatPower = (kw: number | null): Quantity => measure(kw, "kW", 2);
export const formatVoltage = (volts: number | null): Quantity => measure(volts, "V", 0);
export const formatCurrent = (amperes: number | null): Quantity => measure(amperes, "A", 1);
export const formatFrequency = (hertz: number | null): Quantity => measure(hertz, "Hz", 1);
export const formatTemperature = (celsius: number | null): Quantity => measure(celsius, "°C", 0);
export const formatCapacity = (kwp: number | null): Quantity => measure(kwp, "kWp", 1);

/** Cents, and up to four decimals when the tariff has them. */
export const formatTariff = (brlPerKwh: number): string => formatNumber(brlPerKwh, 2, 4);

/** A bare number, for the tags of the charts. */
export const formatWhole = (value: number): string => formatNumber(value, 0);

/** One decimal below 100 kWh, none above, and MWh from 10,000 kWh. The rounded number decides, never "100,0". */
export function formatEnergy(kwh: number | null): Quantity {
  if (kwh !== null && Math.round(kwh) >= 10_000) return measure(kwh / 1000, "MWh", 1);
  if (kwh !== null && Math.round(kwh * 10) >= 1000) return measure(kwh, "kWh", 0);
  return measure(kwh, "kWh", 1);
}

export function formatMoney(brl: number | null, { cents = false }: { cents?: boolean } = {}): Quantity {
  return brl === null ? NO_QUANTITY : { value: formatNumber(brl, cents ? 2 : 0), unit: "R$", unitFirst: true };
}

/** 0.08 becomes "+8%". */
export function formatChange(ratio: number | null): string | null {
  if (ratio === null) return null;
  const percent = Math.round(ratio * 100);
  if (percent === 0) return "0%";
  return `${percent > 0 ? "+" : "−"}${formatNumber(Math.abs(percent), 0)}%`;
}

export function joinQuantity({ value, unit, unitFirst }: Quantity): string {
  if (!unit) return value;
  return unitFirst ? `${unit} ${value}` : `${value} ${unit}`;
}

export function formatDuration(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / MINUTE_MS));
  if (minutes >= DAY_MIN) {
    const days = Math.floor(minutes / DAY_MIN);
    return days === 1 ? "1 dia" : `${days} dias`;
  }
  const hours = Math.floor(minutes / HOUR_MIN);
  const rest = minutes % HOUR_MIN;
  return [hours && `${hours} h`, rest && `${rest} min`].filter(Boolean).join(" ");
}
