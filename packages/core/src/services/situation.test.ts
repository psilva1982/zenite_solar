import type { Overview, StaleReason } from "@zenite/api-client";

import { AppError, type AppErrorCode } from "../errors/app-error";
import { buildFreshness, buildOverview, NOW } from "../testing/fixtures";

import { describeSituation } from "./situation";

const withPower = (freshness: Parameters<typeof buildFreshness>[0], overrides: Partial<Overview> = {}) => {
  const overview = buildOverview(overrides);
  return { ...overview, power: { ...overview.power, freshness: buildFreshness(freshness) } };
};
const describe_ = (overview: Overview, code: AppErrorCode | null = null, now = NOW, answeredAt = now.getTime()) =>
  describeSituation({ overview, error: code && new AppError(code), answeredAt, now });

const readAt = (time: string) => ({ measuredAt: `2026-12-29T${time}:00-03:00` });
const stale = (staleReason: StaleReason) => ({ stale: true, staleReason, ...readAt("13:41") });

test("server down, with data in memory", () => {
  expect(describe_(withPower(readAt("13:55")), "server_unreachable")).toMatchObject({
    kind: "server_unreachable",
    status: { title: "Servidor fora do ar", detail: "leitura de 13:55", tone: "danger", isLive: false },
    notice: "Não consegui falar com o servidor. Estes são os últimos números recebidos.",
    outdated: true,
  });
});

test("server error, with data in memory", () => {
  expect(describe_(withPower(readAt("13:55")), "server_error")).toMatchObject({
    kind: "server_error",
    status: { title: "Servidor com erro", detail: "leitura de 13:55", tone: "danger", isLive: false },
    notice: "O servidor respondeu com erro. Estes são os últimos números recebidos.",
  });
});

test("an answer out of the contract asks for an update", () => {
  expect(describe_(buildOverview(), "outdated_app")).toMatchObject({
    kind: "server_error",
    notice: "Esta versão do Zênite não combina com a do servidor. Atualize o app.",
  });
});

test.each<[StaleReason, string, string]>([
  ["solarman_unavailable", "Solarman sem resposta", "A Solarman não respondeu. Estes são os últimos números recebidos."],
  ["quota_exhausted", "Limite diário atingido", "O limite diário de chamadas acabou. Os números voltam a mudar mais tarde."],
])("stale because of %s", (reason, title, notice) => {
  const expected = { kind: reason, status: { title, detail: "leitura de 13:41", tone: "danger", isLive: false }, notice };

  expect(describe_(withPower(stale(reason)))).toMatchObject(expected);
  // The same reason may come as an error, when the API has nothing stored.
  expect(describe_(withPower(readAt("13:41")), reason)).toMatchObject(expected);
});

test("no data", () => {
  expect(describe_(withPower(readAt("12:00"), { status: "no_data" }), null, new Date("2026-12-29T14:10:00-03:00"))).toMatchObject({
    kind: "no_data",
    status: { title: "Sem dados há 2 h 10 min", detail: null, tone: "danger", isLive: false },
    notice: "O coletor não envia dados desde 12:00. Confira o Wi-Fi de casa.",
  });
});

test("no data and no reading at all", () => {
  expect(describe_(withPower({ measuredAt: null }, { status: "no_data" }))).toMatchObject({
    status: { title: "Sem dados do coletor", detail: null },
    notice: "O coletor não envia dados. Confira o Wi-Fi de casa.",
  });
});

test("resting", () => {
  expect(describe_(withPower(readAt("18:42"), { status: "resting" }), null, new Date("2026-12-29T20:00:00-03:00"))).toEqual({
    kind: "resting",
    status: { title: "Em repouso", panelTitle: "Em repouso", detail: "última leitura 18:42", tone: "idle", isLive: false },
    notice: null,
    outdated: false,
  });
});

test("generating", () => {
  expect(describe_(buildOverview())).toEqual({
    kind: "generating",
    status: { title: "Online", panelTitle: "Coletor online", detail: "atualizado há 3 min", tone: "ok", isLive: true },
    notice: null,
    outdated: false,
  });
  expect(describe_(withPower(readAt("13:52")), null, new Date("2026-12-29T13:52:40-03:00")).status.detail).toBe("atualizado agora");
});

test("the first row that applies wins", () => {
  const staleAndSilent = withPower(stale("solarman_unavailable"), { status: "no_data" });

  expect(describe_(staleAndSilent).kind).toBe("solarman_unavailable");
  expect(describe_(staleAndSilent, "server_unreachable").kind).toBe("server_unreachable");
});

test("a reading of another day says the day", () => {
  const nextMorning = new Date("2026-12-30T08:00:00-03:00");

  expect(describe_(withPower(readAt("13:55")), "server_unreachable", nextMorning).status.detail).toBe("leitura de 29 dez, 13:55");
  expect(describe_(withPower(readAt("12:00"), { status: "no_data" }), null, nextMorning).notice).toContain("desde 29 dez, 12:00");
});

describe("an answer kept in memory while the new one does not come", () => {
  const nextMorning = new Date("2026-12-30T08:00:00-03:00");
  const yesterday = NOW.getTime();

  test("is not of now, even without a failure", () => {
    expect(describe_(withPower(readAt("13:50")), null, nextMorning, yesterday)).toEqual({
      kind: "updating",
      status: { title: "Atualizando", panelTitle: "Atualizando", detail: "leitura de 29 dez, 13:50", tone: "idle", isLive: false },
      notice: null,
      outdated: true,
    });
  });

  test("says nothing about what happens now, but a failure does", () => {
    expect(describe_(withPower(stale("quota_exhausted")), null, nextMorning, yesterday).kind).toBe("updating");
    expect(describe_(withPower(readAt("12:00"), { status: "no_data" }), null, nextMorning, yesterday).kind).toBe("updating");
    expect(describe_(withPower(readAt("13:50")), "server_unreachable", nextMorning, yesterday).kind).toBe("server_unreachable");
  });

  test("is still good within the longest interval, with a slow server", () => {
    const after = (minutes: number) => describe_(buildOverview(), null, new Date(yesterday + minutes * 60_000), yesterday).kind;

    expect(after(18)).toBe("generating");
    expect(after(21)).toBe("updating");
  });
});
