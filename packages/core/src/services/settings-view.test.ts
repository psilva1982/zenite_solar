import { buildSession, buildSettings, NOW } from "../testing/fixtures";

import { buildSettingsView, parseTariff } from "./settings-view";

const view = (settings = buildSettings(), session = buildSession(), isServerReachable = true) =>
  buildSettingsView({ settings, session, isServerReachable, now: NOW });

test("texts", () => {
  expect(view()).toEqual({
    tariff: "0,95",
    quotaText: "No máximo 494 chamadas por dia, das 548 do plano gratuito da Solarman.",
    accountText: "me@example.com",
    sessionText: "Expira em 52 dias",
    serverText: "Conectado",
  });
  expect(view(undefined, undefined, false).serverText).toBe("Fora do ar");
});

test.each([
  [0.95, "0,95"],
  [0.9534, "0,9534"],
  [1, "1,00"],
  [0, "0,00"],
])("tariff %p", (tariffPerKwh, expected) => {
  expect(view(buildSettings({ tariffPerKwh })).tariff).toBe(expected);
});

test.each([
  ["2026-12-30T14:00:00-03:00", "Expira em 1 dia"],
  ["2026-12-29T23:00:00-03:00", "Expira hoje"],
  ["2026-12-29T10:00:00-03:00", "Expira hoje"],
])("session until %s", (expiresAt, expected) => {
  expect(view(undefined, buildSession({ expiresAt })).sessionText).toBe(expected);
});

test.each<[string, number | null]>([
  ["0,95", 0.95],
  ["0.95", 0.95],
  [" 1 ", 1],
  ["0", 0],
  ["9999,9999", 9999.9999],
  ["", null],
  ["abc", null],
  ["-1", null],
  ["10000", null],
  ["0,12345", null],
  ["1.234,56", null],
  ["1e2", null],
])("parseTariff(%p)", (text, expected) => {
  expect(parseTariff(text)).toBe(expected);
});
