import type { Alerts, Inverter, PlantStatus } from "@zenite/api-client";

import { buildAlerts, buildFreshness, buildInverter, buildOverview, NOW } from "../testing/fixtures";

import { buildAlertsView } from "./alerts-view";
import { describeSituation } from "./situation";

const view = (
  alerts: Alerts | null = buildAlerts(),
  inverter: Inverter | null = buildInverter(),
  status: PlantStatus = "generating",
  isKept = false,
) => {
  const overview = buildOverview({ status });
  const situation = describeSituation({ overview, error: null, answeredAt: NOW.getTime(), now: NOW });
  return buildAlertsView({ alerts, inverter, situation, isKept, now: NOW });
};

test.each([
  [{ inverterState: "alarm", collectorState: "online" }, "generating", "Inversor em alarme"],
  [{ inverterState: "alarm", collectorState: "alarm" }, "no_data", "Inversor em alarme"],
  [{ inverterState: "online", collectorState: "alarm" }, "generating", "Coletor em alarme"],
  [{ inverterState: "online", collectorState: "online" }, "no_data", "Coletor sem enviar dados"],
  [{ inverterState: "offline", collectorState: "online" }, "resting", "Inversor em repouso"],
  [{ inverterState: "online", collectorState: "online" }, "generating", "Inversor e coletor online"],
  [{ inverterState: "unknown", collectorState: "online" }, "generating", "Estado do inversor desconhecido"],
  [{ inverterState: "online", collectorState: "offline" }, "generating", "Estado do coletor desconhecido"],
] as const)("state %j while %s", (states, status, expected) => {
  const { title, detail } = view(buildAlerts(), buildInverter(states), status).state;

  expect([title, detail]).toContain(expected);
  if (expected.endsWith("em alarme")) expect([title, detail]).not.toContain("Nenhum alerta ativo");
});

test("no active alert", () => {
  const { state, activeSummary, month, listNote } = view();

  expect(state).toEqual({ title: "Nenhum alerta ativo", detail: "Inversor e coletor online", tone: "ok" });
  expect(activeSummary).toBe("Nenhum ativo");
  expect(month).toBe("Dezembro");
  expect(listNote).toBeNull();
});

test("the alerts of the month", () => {
  expect(view().items).toEqual([
    expect.objectContaining({ name: "Collector offline", when: "23 dez, 14:10", level: "Aviso", duration: "25 min", summary: "23 dez, 14:10 · durou 25 min" }),
    expect.objectContaining({ name: "Grid overvoltage", duration: "4 min" }),
    expect.objectContaining({ duration: "1 h 12 min" }),
  ]);
  expect(new Set(view().items.map(({ id }) => id)).size).toBe(3);
});

test("an active alert", () => {
  const items = [{ name: "Grid lost", level: "fault" as const, startedAt: "2026-12-29T13:10:00-03:00", endedAt: null }];
  const { state, activeSummary, items: list } = view(buildAlerts({ items }));

  expect(state).toMatchObject({ title: "1 alerta ativo", tone: "danger" });
  expect(activeSummary).toBe("1 ativo");
  expect(list[0]).toMatchObject({ when: "13:10", level: "Falha", duration: "em andamento", summary: "13:10 · em andamento" });
});

test("levels", () => {
  const items = (["notice", "warning", "fault", null] as const).map((level) => ({
    name: "Alert",
    level,
    startedAt: "2026-12-23T14:10:00-03:00",
    endedAt: "2026-12-23T14:35:00-03:00",
  }));

  expect(view(buildAlerts({ items })).items.map(({ level }) => level)).toEqual(["Informação", "Aviso", "Falha", "Sem nível"]);
});

test("a list that Solarman blocks is not an empty list", () => {
  const blocked = view(buildAlerts({ available: false, items: [] }));

  expect(blocked.activeSummary).toBe("Indisponível");
  expect(blocked.state).toEqual({ title: "Inversor e coletor online", detail: null, tone: "ok" });
  expect(blocked.listNote).toBe(
    "Histórico de alertas indisponível. A Solarman ainda não liberou a lista para este aplicativo.",
  );
});

test("an alarm shows up even with the list blocked", () => {
  const { activeSummary, state } = view(buildAlerts({ available: false, items: [] }), buildInverter({ inverterState: "alarm" }));

  expect(activeSummary).toBe("Inversor em alarme");
  expect(state).toEqual({ title: "Inversor em alarme", detail: null, tone: "danger" });
});

test("a month without alerts says so", () => {
  expect(view(buildAlerts({ items: [] })).listNote).toBe("Nenhum alerta em dezembro.");
});

test("a failure to read is never the absence of alerts", () => {
  expect(view(null).activeSummary).toBe("Indisponível");
  expect(view(null).listNote).toBeNull();
  expect(view(buildAlerts(), null).state).toMatchObject({ detail: "Estado do inversor desconhecido", tone: "warning" });
});

test("a list that was never fetched is not an empty list", () => {
  const freshness = buildFreshness({ fetchedAt: null, stale: true, staleReason: "solarman_unavailable" });
  const unknown = view(buildAlerts({ items: [], freshness }));

  expect(unknown).toMatchObject({ activeSummary: "Indisponível", staleNote: "Sem dados", state: { title: "Inversor e coletor online" } });
});

test("a list that could not be updated says it", () => {
  const freshness = buildFreshness({ stale: true, fetchedAt: "2026-12-29T13:41:00-03:00" });

  expect(view(buildAlerts({ freshness })).staleNote).toBe("Dados de 13:41");
  expect(view().staleNote).toBeNull();
});

test("a list kept in memory says when it was read, and a blocked one has nothing to say", () => {
  expect(view(buildAlerts(), buildInverter(), "generating", true).staleNote).toBe("Dados de 13:52");

  const blocked = buildAlerts({ available: false, items: [], freshness: buildFreshness({ measuredAt: null, fetchedAt: null, stale: true }) });
  expect(view(blocked, buildInverter(), "generating", true).staleNote).toBeNull();
});

test("the equipment is not called online by an old answer, but an alarm stays", () => {
  const nextMorning = new Date("2026-12-30T08:00:00-03:00");
  const situation = describeSituation({ overview: buildOverview(), error: null, answeredAt: NOW.getTime(), now: nextMorning });
  const blocked = buildAlerts({ available: false, items: [] });
  const stateOf = (inverter: Inverter) => buildAlertsView({ alerts: blocked, inverter, situation, isKept: true, now: nextMorning }).state;

  expect(stateOf(buildInverter())).toEqual({ title: "Verificando o inversor e o coletor", detail: null, tone: "warning" });
  expect(stateOf(buildInverter({ inverterState: "alarm" })).title).toBe("Inversor em alarme");
});
