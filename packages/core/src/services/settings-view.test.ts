import type { Session } from "@zenite/api-client";

import { buildSession, buildSettings, NOW } from "../testing/fixtures";

import { buildAccountView, buildSettingsView, parseTariff } from "./settings-view";

const account = (session: Session | null = buildSession(), isServerReachable: boolean | null = true) =>
  buildAccountView({ session, isServerReachable, now: NOW });

test("settings", () => {
  expect(buildSettingsView(buildSettings())).toEqual({
    tariff: "0,95",
    quotaText: "No máximo 494 chamadas por dia, das 548 do plano gratuito da Solarman.",
  });
});

test.each([
  [0.95, "0,95"],
  [0.9534, "0,9534"],
  [1, "1,00"],
  [0, "0,00"],
])("tariff %p", (tariffPerKwh, expected) => {
  expect(buildSettingsView(buildSettings({ tariffPerKwh })).tariff).toBe(expected);
});

test("account", () => {
  expect(account()).toEqual({
    email: "me@example.com",
    session: "Expira em 52 dias",
    server: "Conectado",
    tone: "ok",
    summary: "Conectado como me@example.com · sessão expira em 52 dias",
  });
  expect(account(buildSession(), false)).toMatchObject({ server: "Fora do ar", tone: "danger", summary: "Servidor fora do ar" });
  expect(account(null, null)).toEqual({ email: "—", session: "—", server: "—", tone: "idle", summary: "Verificando a conexão" });
  expect(account(null, true)).toMatchObject({ email: "—", session: "—", server: "Conectado", summary: "Servidor conectado" });
});

test.each([
  ["2026-12-30T14:00:00-03:00", "Expira em 1 dia"],
  ["2026-12-29T23:00:00-03:00", "Expira hoje"],
  ["2026-12-29T10:00:00-03:00", "Expira hoje"],
])("session until %s", (expiresAt, expected) => {
  expect(account(buildSession({ expiresAt })).session).toBe(expected);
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
