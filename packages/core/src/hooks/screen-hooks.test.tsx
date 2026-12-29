import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";

import type { PeriodSelection } from "../services/period-selection";
import { SessionProvider } from "../session/session-provider";
import { buildAlerts, buildFreshness, buildInverter, installFakeApi, NOW, type FakeApi } from "../testing";

import { useAccount } from "./use-account";
import { useAlertsView } from "./use-alerts-view";
import { useHistory } from "./use-history";
import { usePlantSituation } from "./use-plant-situation";
import { usePlantToday } from "./use-plant-today";

let api: FakeApi;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  api = installFakeApi();
});
afterEach(() => {
  api.restore();
  jest.useRealTimers();
});

function SignedIn({ children }: PropsWithChildren) {
  const store = { read: async () => "saved", save: async () => {}, clear: async () => {} };
  return (
    <SessionProvider apiUrl="http://api" client="mobile" tokenStore={store}>
      {children}
    </SessionProvider>
  );
}

const render = <T, P>(hook: (props: P) => T, initialProps?: P) => renderHook(hook, { wrapper: SignedIn, initialProps });
const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

describe("today in the plant", () => {
  test("comes from the time zone of the plant, and before the first answer, from the one of the device", async () => {
    // 22:30 of the 31st in the plant, and already January in UTC.
    jest.setSystemTime(new Date("2026-12-31T22:30:00-03:00"));
    const { result } = render(() => usePlantToday());
    expect(result.current).toBe("2027-01-01");

    await pass(0);

    expect(result.current).toBe("2026-12-31");
  });
});

describe("history", () => {
  const month: PeriodSelection = { period: "month", date: "2026-12" };
  const both = (selection: PeriodSelection, settled = selection) => ({ selection, settled });

  test("the period has a name before its data arrives", async () => {
    api.set("getGeneration", "pending");
    const { result } = render(useHistory, both(month));
    await pass(0);

    expect(result.current).toMatchObject({ heading: { title: "Dezembro de 2026" }, view: null, error: null, isLoading: true });
  });

  test("shows the view, with the savings of the settings, and stops at the first and the last period", async () => {
    const { result, rerender } = render(useHistory, both(month));
    await pass(0);

    expect(result.current.view?.total.value).toBe("512");
    expect(result.current.view?.table?.rows[0]?.cells[2]).toBe("R$ 17,67");
    expect(result.current).toMatchObject({ canGoBack: true, canGoForward: false, isLoading: false });

    rerender(both({ period: "month", date: "2024-01" }));
    expect(result.current).toMatchObject({ canGoBack: false, canGoForward: true });
  });

  test("while the arrows move, the numbers of the old period are gone", async () => {
    const { result, rerender } = render(useHistory, both(month));
    await pass(0);

    rerender(both({ period: "month", date: "2026-11" }, month));

    expect(result.current).toMatchObject({ heading: { title: "Novembro de 2026" }, view: null, isLoading: true });
  });

  test("a failure is of the history only", async () => {
    api.set("getGeneration", { status: 502, problem: "solarman_unavailable" });
    const { result } = render(useHistory, both(month));
    await pass(0);

    expect(result.current).toMatchObject({ view: null, isLoading: false, error: { code: "solarman_unavailable" } });
  });

  test("old data stays on the screen when updating it fails", async () => {
    const { result } = render(useHistory, both(month));
    await pass(0);
    api.set("getGeneration", { status: 502, problem: "solarman_unavailable" });
    await pass(6 * 60_000);

    expect(result.current.view?.total.value).toBe("512");
    expect(result.current.error).toBeNull();
  });
});

describe("alerts", () => {
  const useView = () => useAlertsView(usePlantSituation());

  test("joins the alerts, the inverter and the situation", async () => {
    const { result } = render(useView);
    expect(result.current).toMatchObject({ view: null, isLoading: true });
    await pass(0);

    expect(result.current.view).toMatchObject({ activeSummary: "Nenhum ativo", state: { detail: "Inversor e coletor online" } });
    expect(result.current).toMatchObject({ error: null, isLoading: false });
  });

  test("an alarm shows up even with the list blocked", async () => {
    api.set("getAlerts", { body: buildAlerts({ available: false, items: [], freshness: buildFreshness({ measuredAt: null, fetchedAt: null }) }) });
    api.set("getInverter", { body: buildInverter({ inverterState: "alarm" }) });
    const { result } = render(useView);
    await pass(0);

    expect(result.current.view).toMatchObject({ activeSummary: "Inversor em alarme" });
  });

  test("a failure of the list keeps the state of the equipment", async () => {
    api.set("getAlerts", { status: 502, problem: "solarman_unavailable" });
    const { result } = render(useView);
    await pass(0);

    expect(result.current.view?.state.title).toBe("Inversor e coletor online");
    expect(result.current.error).toMatchObject({ code: "solarman_unavailable" });
  });

  test("waits for what is still missing, so that nothing is called unknown too early", async () => {
    api.set("getInverter", "pending");
    const { result } = render(useView);
    await pass(0);

    expect(result.current).toMatchObject({ view: null, isLoading: true });
  });

  test("without the situation of the plant there is nothing to say", async () => {
    api.set("getOverview", { status: 502, problem: "solarman_unavailable" });
    const { result } = render(useView);
    await pass(0);

    expect(result.current).toMatchObject({ view: null, isLoading: false, error: null });
  });
});

describe("account", () => {
  test("knows whether the server answers", async () => {
    const { result } = render(() => useAccount());
    expect(result.current.server).toBe("—");
    await pass(0);
    expect(result.current).toMatchObject({ email: "me@example.com", server: "Conectado" });
  });

  test("a server that answers with an error is still there", async () => {
    api.set("getCurrentSession", { status: 500, problem: "internal_error" });
    const { result } = render(() => useAccount());
    await pass(0);
    expect(result.current).toMatchObject({ email: "—", server: "Conectado" });
  });

  test("a server that went away", async () => {
    api.set("getCurrentSession", "offline");
    const { result } = render(() => useAccount());
    await pass(3000);
    expect(result.current.server).toBe("Fora do ar");
  });
});
