import type { Session, Settings } from "@zenite/api-client";

import { formatTariff } from "../formats/numbers";
import { readPlantTime } from "../formats/plant-time";
import { lowerFirst, NO_VALUE } from "../texts/texts";

export interface SettingsView {
  tariff: string;
  quotaText: string;
}

export interface AccountView {
  email: string;
  session: string;
  server: string;
  tone: "ok" | "danger" | "idle";
  /** Everything in one line, for the web app. */
  summary: string;
}

interface AccountInput {
  /** Null while it is not known. */
  session: Session | null;
  isServerReachable: boolean | null;
  now: Date;
}

/** 200,000 calls per year. */
const FREE_CALLS_PER_DAY = 548;
const DAY_MS = 24 * 60 * 60_000;
const TARIFF = /^\d{1,4}(?:[.,]\d{1,4})?$/;

export function buildSettingsView({ tariffPerKwh, estimatedDailyCalls }: Settings): SettingsView {
  return {
    tariff: formatTariff(tariffPerKwh),
    quotaText: `No máximo ${estimatedDailyCalls} chamadas por dia, das ${FREE_CALLS_PER_DAY} do plano gratuito da Solarman.`,
  };
}

export function buildAccountView({ session, isServerReachable, now }: AccountInput): AccountView {
  const expiration = session && describeExpiration(session.expiresAt, now);
  const account = { email: session?.email ?? NO_VALUE, session: expiration ?? NO_VALUE };

  if (isServerReachable === null) return { ...account, server: NO_VALUE, tone: "idle", summary: "Verificando a conexão" };
  if (!isServerReachable) return { ...account, server: "Fora do ar", tone: "danger", summary: "Servidor fora do ar" };
  return {
    ...account,
    server: "Conectado",
    tone: "ok",
    summary: session && expiration ? `Conectado como ${session.email} · sessão ${lowerFirst(expiration)}` : "Servidor conectado",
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
