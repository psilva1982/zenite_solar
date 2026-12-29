import type { Session, Settings } from "@zenite/api-client";

import { formatTariff } from "../formats/numbers";
import { readPlantTime } from "../formats/plant-time";

export interface SettingsView {
  tariff: string;
  quotaText: string;
  accountText: string;
  sessionText: string;
  serverText: string;
}

interface SettingsInput {
  settings: Settings;
  session: Session;
  isServerReachable: boolean;
  now: Date;
}

/** 200,000 calls per year. */
const FREE_CALLS_PER_DAY = 548;
const DAY_MS = 24 * 60 * 60_000;
const TARIFF = /^\d{1,4}(?:[.,]\d{1,4})?$/;

export function buildSettingsView({ settings, session, isServerReachable, now }: SettingsInput): SettingsView {
  return {
    tariff: formatTariff(settings.tariffPerKwh),
    quotaText: `No máximo ${settings.estimatedDailyCalls} chamadas por dia, das ${FREE_CALLS_PER_DAY} do plano gratuito da Solarman.`,
    accountText: session.email,
    sessionText: describeExpiration(session.expiresAt, now),
    serverText: isServerReachable ? "Conectado" : "Fora do ar",
  };
}

/** Reads what was typed, with comma or point. Null when it is not a tariff. */
export function parseTariff(text: string): number | null {
  const typed = text.trim();
  return TARIFF.test(typed) ? Number(typed.replace(",", ".")) : null;
}

function describeExpiration(expiresAt: string, now: Date): string {
  const days = Math.floor((readPlantTime(expiresAt).epochMs - now.getTime()) / DAY_MS);
  if (days < 1) return "Expira hoje";
  return days === 1 ? "Expira em 1 dia" : `Expira em ${days} dias`;
}
