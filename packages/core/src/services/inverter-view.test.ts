import type { Inverter, Overview } from "@zenite/api-client";

import { AppError } from "../errors/app-error";
import { joinQuantity } from "../formats/numbers";
import { buildFreshness, buildInverter, buildOverview, NOW } from "../testing/fixtures";

import { buildInverterView } from "./inverter-view";
import { describeSituation } from "./situation";

const situationOf = (overview: Overview, error: AppError | null = null) =>
  describeSituation({ overview, error, answeredAt: NOW.getTime(), now: NOW });
const view = (inverter: Inverter = buildInverter(), overview: Overview = buildOverview(), isKept = false) =>
  buildInverterView({ inverter, overview, situation: situationOf(overview), isKept, now: NOW });

const value = (rows: { label: string; value: string }[], label: string) => rows.find((row) => row.label === label)?.value;

test("measurements", () => {
  const { subtitle, strings, output, temperature } = view();

  expect(subtitle).toBe("Bedin Solar on-grid · gerando normalmente");
  expect(strings.map(({ title, quantity, detail }) => [title, joinQuantity(quantity), detail])).toEqual([
    ["String DC1", "1,78 kW", "312 V · 5,7 A"],
    ["String DC2", "1,74 kW", "310 V · 5,6 A"],
  ]);
  expect(output).toMatchObject({ title: "Saída para a rede (CA)", detail: "221 V · 15,5 A", aside: "60,0 Hz", note: null });
  expect(temperature).toMatchObject({ title: "Temperatura", quantity: { value: "46", unit: "°C" }, detail: "Lida há 3 min" });
});

test("each string has its share of the power", () => {
  expect(view().strings.map(({ share }) => share?.toFixed(2))).toEqual(["0.51", "0.49"]);

  const dark = buildInverter().strings.map((item) => ({ ...item, powerKw: 0 }));
  expect(view(buildInverter({ strings: dark })).strings.map(({ share }) => share)).toEqual([null, null]);
});

test("equipment and plant", () => {
  const { equipment, plant, highlights } = view();

  expect(highlights).toEqual([
    { label: "Temperatura", value: "46 °C" },
    { label: "Coletor Wi-Fi", value: "Online · há 3 min" },
    { label: "Capacidade instalada", value: "5,5 kWp" },
  ]);
  expect(equipment).toEqual([
    { label: "Inversor", value: "Bedin Solar on-grid" },
    { label: "Estado", value: "Online" },
    { label: "Número de série", value: "0000000000" },
    { label: "Coletor Wi-Fi", value: "Online · há 3 min" },
    { label: "Capacidade", value: "5,5 kWp" },
    { label: "Total gerado", value: "14,3 MWh" },
  ]);
  expect(plant).toEqual([
    { label: "Inversor", value: "Bedin Solar on-grid" },
    { label: "Entradas", value: "2 strings (DC1, DC2)" },
    { label: "Coletor", value: "Wi-Fi Solarman" },
    { label: "Capacidade", value: "5,5 kWp" },
    { label: "Total gerado", value: "14,3 MWh" },
  ]);
});

test("what is unknown", () => {
  const overview = buildOverview({ plant: { name: "Casa", capacityKwp: null, inverterName: null } });
  const { subtitle, equipment, plant } = view(buildInverter({ serialNumber: null, strings: [] }), overview);

  expect(subtitle).toBe("Inversor · gerando normalmente");
  expect(value(equipment, "Número de série")).toBe("—");
  expect(value(equipment, "Capacidade")).toBe("—");
  expect(value(plant, "Entradas")).toBe("—");
});

test("a single input", () => {
  const [first] = buildInverter().strings;
  expect(value(view(buildInverter({ strings: first ? [first] : [] })).plant, "Entradas")).toBe("1 string (DC1)");
});

test.each([
  ["online", "Online"],
  ["alarm", "Em alarme"],
  ["offline", "Offline"],
  ["unknown", "Desconhecido"],
] as const)("state %s", (inverterState, expected) => {
  expect(value(view(buildInverter({ inverterState })).equipment, "Estado")).toBe(expected);
});

test("with a notice, every measurement says when it was read", () => {
  const freshness = buildFreshness({ measuredAt: "2026-12-29T12:00:00-03:00" });
  const base = buildOverview({ status: "no_data" });
  const overview = { ...base, power: { ...base.power, freshness } };
  const { subtitle, strings, output, temperature } = view(buildInverter({ freshness }), overview);

  expect(subtitle).toBe("Bedin Solar on-grid · sem dados há 1 h 53 min");
  for (const card of [...strings, output, temperature]) expect(card.note).toBe("Última leitura 12:00");
  expect(temperature.detail).toBe("");
});

test("a silent collector is not called online", () => {
  const freshness = buildFreshness({ measuredAt: "2026-12-29T12:00:00-03:00" });
  const { equipment } = view(buildInverter({ freshness }), buildOverview({ status: "no_data" }));

  expect(value(equipment, "Coletor Wi-Fi")).toBe("Sem enviar dados · há 1 h 53 min");
});

test("a reading without tension nor current", () => {
  const ac = { voltage: null, current: null, powerKw: null, frequencyHz: null };

  expect(view(buildInverter({ ac })).output).toMatchObject({ quantity: { value: "—" }, detail: "—", aside: null });
});

test("measurements that could not be updated say it", () => {
  const freshness = buildFreshness({ stale: true, fetchedAt: "2026-12-29T13:41:00-03:00" });

  expect(view(buildInverter({ freshness })).output.note).toBe("Dados de 13:41");
});

test("a notice about the server keeps the subtitle short", () => {
  const overview = buildOverview();
  const situation = situationOf(overview, new AppError("server_unreachable"));

  expect(buildInverterView({ inverter: buildInverter(), overview, situation, isKept: false, now: NOW }).subtitle).toBe(
    "Bedin Solar on-grid · servidor fora do ar",
  );
});

test("the measurements as a table", () => {
  const { table } = view();

  expect(table.columns).toEqual(["Medição", "Tensão", "Corrente", "Potência"]);
  expect(table.rows.map(({ label, cells }) => [label, ...cells])).toEqual([
    ["String DC1", "312 V", "5,7 A", "1,78 kW"],
    ["String DC2", "310 V", "5,6 A", "1,74 kW"],
    ["Saída CA", "221 V", "15,5 A", "3,42 kW"],
  ]);
  expect(table.note).toBe("Temperatura do inversor 46 °C · Rede 60,0 Hz");
});

test("the table says when it was read, and leaves out what is unknown", () => {
  const freshness = buildFreshness({ measuredAt: "2026-12-29T12:00:00-03:00" });
  const inverter = buildInverter({ temperatureC: null, freshness });

  expect(view(inverter, buildOverview({ status: "no_data" })).table.note).toBe("Rede 60,0 Hz · Última leitura 12:00");
});

test("measurements kept in memory say when they were read, even with the plant up to date", () => {
  const { strings, output, temperature, table } = view(buildInverter(), buildOverview(), true);

  for (const { note } of [...strings, output, temperature]) expect(note).toBe("Última leitura 13:50");
  expect(table.note).toContain("Última leitura 13:50");
});

test("a total that could not be updated says it", () => {
  const freshness = buildFreshness({ stale: true, staleReason: "solarman_unavailable", fetchedAt: "2026-12-26T09:00:00-03:00" });
  const { equipment, plant } = view(buildInverter(), buildOverview({ total: { energyKwh: 9000, freshness } }));

  for (const rows of [equipment, plant]) expect(value(rows, "Total gerado")).toMatch(/ · dados de 26 dez, 09:00$/);
});
