import type { Alert, AlertLevel, Alerts, Inverter } from "@zenite/api-client";

import { formatDuration } from "../formats/numbers";
import { formatMoment, monthName, readPlantTime } from "../formats/plant-time";
import { capitalize } from "../texts/texts";

import { staleNote } from "./overview-view";
import type { Situation } from "./situation";

export type AlertTone = "ok" | "warning" | "danger";

export interface AlertItemView {
  id: string;
  name: string;
  when: string;
  level: string;
  duration: string;
  /** "23 dez, 14:10 · durou 25 min" */
  summary: string;
}

export interface AlertsView {
  state: { title: string; detail: string | null; tone: AlertTone };
  /** For the card of the home screen. */
  activeSummary: string;
  month: string;
  /** Takes the place of the list, when Solarman blocks it or when it is empty. Null when reading it failed. */
  listNote: string | null;
  staleNote: string | null;
  items: AlertItemView[];
}

interface AlertsInput {
  /** Null when it could not be read. */
  alerts: Alerts | null;
  inverter: Inverter | null;
  situation: Situation;
  /** True when the list could not be updated. */
  isKept: boolean;
  now: Date;
}

interface Condition {
  text: string;
  tone: AlertTone;
}

const LEVELS: Record<AlertLevel, string> = { notice: "Informação", warning: "Aviso", fault: "Falha" };

const UNAVAILABLE = "Histórico de alertas indisponível. A Solarman ainda não liberou a lista para este aplicativo.";

export function buildAlertsView({ alerts, inverter, situation, isKept, now }: AlertsInput): AlertsView {
  const condition = describeCondition(inverter, situation);
  const isListKnown = alerts !== null && alerts.available && alerts.freshness.fetchedAt !== null;
  const activeCount = isListKnown ? alerts.items.filter(({ endedAt }) => endedAt === null).length : null;

  return {
    state: describeState(condition, activeCount),
    activeSummary: condition.tone === "danger" ? condition.text : summarizeActive(activeCount),
    month: alerts ? capitalize(monthName(alerts.month)) : "",
    listNote: describeList(alerts, isListKnown),
    staleNote: alerts?.available ? staleNote({ ...alerts.freshness, stale: alerts.freshness.stale || isKept }, now) : null,
    items: isListKnown ? alerts.items.map((alert, index) => describeAlert(alert, index, now)) : [],
  };
}

function describeList(alerts: Alerts | null, isListKnown: boolean): string | null {
  if (alerts?.available === false) return UNAVAILABLE;
  return isListKnown && alerts?.items.length === 0 ? `Nenhum alerta em ${monthName(alerts.month)}.` : null;
}

/** State of the equipment. The first case that applies wins. */
function describeCondition(inverter: Inverter | null, { kind }: Situation): Condition {
  if (inverter?.inverterState === "alarm") return { text: "Inversor em alarme", tone: "danger" };
  if (inverter?.collectorState === "alarm") return { text: "Coletor em alarme", tone: "danger" };
  if (kind === "updating") return { text: "Verificando o inversor e o coletor", tone: "warning" };
  if (kind === "no_data") return { text: "Coletor sem enviar dados", tone: "warning" };
  if (kind === "resting") return { text: "Inversor em repouso", tone: "ok" };
  if (inverter?.inverterState !== "online") return { text: "Estado do inversor desconhecido", tone: "warning" };
  if (inverter.collectorState !== "online") return { text: "Estado do coletor desconhecido", tone: "warning" };
  return { text: "Inversor e coletor online", tone: "ok" };
}

function describeState(condition: Condition, activeCount: number | null): AlertsView["state"] {
  const countText = activeCount === null ? null : countAlerts(activeCount);

  if (condition.tone === "danger") return { title: condition.text, detail: activeCount ? countText : null, tone: "danger" };
  if (countText === null) return { title: condition.text, detail: null, tone: condition.tone };
  return { title: countText, detail: condition.text, tone: activeCount ? "danger" : condition.tone };
}

function countAlerts(count: number): string {
  if (count === 0) return "Nenhum alerta ativo";
  return count === 1 ? "1 alerta ativo" : `${count} alertas ativos`;
}

function summarizeActive(count: number | null): string {
  if (count === null) return "Indisponível";
  if (count === 0) return "Nenhum ativo";
  return count === 1 ? "1 ativo" : `${count} ativos`;
}

function describeAlert({ name, level, startedAt, endedAt }: Alert, index: number, now: Date): AlertItemView {
  const when = formatMoment(startedAt, now);
  const duration = endedAt && formatDuration(readPlantTime(endedAt).epochMs - readPlantTime(startedAt).epochMs);

  return {
    id: `${startedAt}-${index}`,
    name,
    when,
    level: level ? LEVELS[level] : "Sem nível",
    duration: duration ?? "em andamento",
    summary: `${when} · ${duration ? `durou ${duration}` : "em andamento"}`,
  };
}
