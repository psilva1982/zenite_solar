import type { DeviceState, Inverter, InverterOutput, Overview } from "@zenite/api-client";

import {
  formatCapacity,
  formatCurrent,
  formatEnergy,
  formatFrequency,
  formatPower,
  formatTemperature,
  formatVoltage,
  joinQuantity,
  type Quantity,
} from "../formats/numbers";
import { formatMoment } from "../formats/plant-time";
import { lowerFirst, NO_VALUE } from "../texts/texts";

import { keptText, plantDay, staleNote } from "./overview-view";
import { formatAge, type Situation } from "./situation";

export interface MeasurementView {
  title: string;
  quantity: Quantity;
  detail: string;
  /** Shown apart from the detail, as the frequency. */
  aside: string | null;
  /** Says when it was read, when that was not now. */
  note: string | null;
}

export interface StringView extends MeasurementView {
  /** Part of the power of all strings, from 0 to 1. Null when there is no power. */
  share: number | null;
}

export interface FactView {
  label: string;
  value: string;
}

export interface MeasurementTable {
  columns: string[];
  rows: { label: string; cells: string[] }[];
  /** What does not fit in the columns. */
  note: string;
}

export interface InverterView {
  subtitle: string;
  strings: StringView[];
  output: MeasurementView;
  /** The same measurements in a single block, for the web app. */
  table: MeasurementTable;
  temperature: MeasurementView;
  equipment: FactView[];
  plant: FactView[];
  /** Short list for the mobile app. */
  highlights: FactView[];
}

interface InverterInput {
  inverter: Inverter;
  overview: Overview;
  situation: Situation;
  /** True when the measurements could not be updated, even with the plant up to date. */
  isKept: boolean;
  now: Date;
}

const STATES: Record<DeviceState, string> = {
  online: "Online",
  alarm: "Em alarme",
  offline: "Offline",
  unknown: "Desconhecido",
};

export function buildInverterView({ inverter, overview, situation, isKept, now }: InverterInput): InverterView {
  const { strings, ac, temperatureC, serialNumber, inverterState, freshness } = inverter;
  const { measuredAt } = freshness;
  const name = overview.plant.inverterName ?? "Inversor";
  const activity = situation.kind === "generating" ? "gerando normalmente" : lowerFirst(situation.status.title);
  const age = measuredAt && formatAge(measuredAt, now);
  const note = situation.outdated || isKept ? readingNote(measuredAt, now) : staleNote(freshness, now);

  const stringsPower = strings.reduce((total, { powerKw }) => total + (powerKw ?? 0), 0);

  const capacity = joinQuantity(formatCapacity(overview.plant.capacityKwp));
  const collector: FactView = {
    label: "Coletor Wi-Fi",
    value: [describeCollector(inverter, situation), age].filter(Boolean).join(" · "),
  };
  const totalNote = keptText(overview.total.freshness, { situation, now, today: plantDay(overview, now) });
  const total = [joinQuantity(formatEnergy(overview.total.energyKwh)), totalNote && lowerFirst(totalNote)];
  const shared: FactView[] = [
    { label: "Capacidade", value: capacity },
    { label: "Total gerado", value: total.filter(Boolean).join(" · ") },
  ];

  return {
    subtitle: `${name} · ${activity}`,
    strings: strings.map((item) => ({
      title: `String ${item.name}`,
      quantity: formatPower(item.powerKw),
      detail: describeTension(item),
      aside: null,
      note,
      share: item.powerKw === null || stringsPower === 0 ? null : item.powerKw / stringsPower,
    })),
    output: {
      title: "Saída para a rede (CA)",
      quantity: formatPower(ac.powerKw),
      detail: describeTension(ac),
      aside: ac.frequencyHz === null ? null : joinQuantity(formatFrequency(ac.frequencyHz)),
      note,
    },
    table: buildTable(inverter, note),
    temperature: {
      title: "Temperatura",
      quantity: formatTemperature(temperatureC),
      detail: note === null && age ? `Lida ${age}` : "",
      aside: null,
      note,
    },
    equipment: [
      { label: "Inversor", value: name },
      { label: "Estado", value: STATES[inverterState] },
      { label: "Número de série", value: serialNumber ?? NO_VALUE },
      collector,
      ...shared,
    ],
    plant: [
      { label: "Inversor", value: name },
      { label: "Entradas", value: describeInputs(inverter) },
      { label: "Coletor", value: "Wi-Fi Solarman" },
      ...shared,
    ],
    highlights: [
      { label: "Temperatura", value: joinQuantity(formatTemperature(temperatureC)) },
      collector,
      { label: "Capacidade instalada", value: capacity },
    ],
  };
}

function buildTable({ strings, ac, temperatureC }: Inverter, note: string | null): MeasurementTable {
  const cellsOf = ({ voltage, current, powerKw }: Pick<InverterOutput, "voltage" | "current" | "powerKw">) =>
    [formatVoltage(voltage), formatCurrent(current), formatPower(powerKw)].map(joinQuantity);

  return {
    columns: ["Medição", "Tensão", "Corrente", "Potência"],
    rows: [
      ...strings.map((item) => ({ label: `String ${item.name}`, cells: cellsOf(item) })),
      { label: "Saída CA", cells: cellsOf(ac) },
    ],
    note: [
      temperatureC === null ? null : `Temperatura do inversor ${joinQuantity(formatTemperature(temperatureC))}`,
      ac.frequencyHz === null ? null : `Rede ${joinQuantity(formatFrequency(ac.frequencyHz))}`,
      note,
    ]
      .filter(Boolean)
      .join(" · "),
  };
}

function readingNote(measuredAt: string | null, now: Date): string {
  return measuredAt ? `Última leitura ${formatMoment(measuredAt, now)}` : "Sem leitura";
}

function describeTension({ voltage, current }: Pick<InverterOutput, "voltage" | "current">): string {
  if (voltage === null && current === null) return NO_VALUE;
  return `${joinQuantity(formatVoltage(voltage))} · ${joinQuantity(formatCurrent(current))}`;
}

/** Solarman takes a while to notice that the collector is silent, and goes on calling it online. */
function describeCollector({ collectorState }: Inverter, { kind }: Situation): string {
  return kind === "no_data" && collectorState === "online" ? "Sem enviar dados" : STATES[collectorState];
}

function describeInputs({ strings }: Inverter): string {
  if (strings.length === 0) return NO_VALUE;
  const names = strings.map(({ name }) => name).join(", ");
  return `${strings.length} ${strings.length === 1 ? "string" : "strings"} (${names})`;
}
