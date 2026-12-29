import { act, renderHook } from "@testing-library/react";
import { useState, type PropsWithChildren } from "react";

import type { BarChartView, GenerationView } from "../services/generation-view";
import type { PeriodSelection } from "../services/period-selection";
import { SessionProvider } from "../session/session-provider";
import {
  buildAlerts,
  buildFreshness,
  buildGeneration,
  buildInverter,
  buildOverview,
  installFakeApi,
  NOW,
  type FakeApi,
} from "../testing";

import { useAccount } from "./use-account";
import { useAlertsView } from "./use-alerts-view";
import { useHistory } from "./use-history";
import { useInverterView } from "./use-inverter-view";
import { usePeriodNavigation } from "./use-period-navigation";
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

    expect(result.current.view).toMatchObject({ total: { value: "512" }, staleNote: "Dados de 13:52" });
    expect(result.current.error).toBeNull();
  });
});

describe("going from a period to another", () => {
  function useBrowsing() {
    const [selection, setSelection] = useState<PeriodSelection>({ period: "month", date: "2026-12" });
    const navigation = usePeriodNavigation({ selection, onOpen: setSelection });
    return { ...useHistory(navigation), navigation };
  }
  const december = { period: "month", date: "2026-12" } as const;
  const november = () => ({ body: buildGeneration("month", { date: "2026-11-01", totalKwh: 560 }) });
  const callsFor = (date: string) => api.calls.filter(({ params }) => params.date === date).length;
  const ratiosOf = (view: GenerationView | null) => (view?.chart as BarChartView).bars.map(({ ratio }) => ratio);

  /** The arrows stop, and what they ask for has time to arrive. */
  async function settle() {
    await pass(500);
    await pass(0);
  }

  async function open() {
    api.set("getGeneration", ({ params }) =>
      params.date === "2026-11" ? november() : { body: buildGeneration(params.period as "month") },
    );
    const { result } = render(useBrowsing);
    await pass(0);
    const { navigation } = result.current;
    expect(navigation.selection).toEqual(december);
    return { result, shift: (step: -1 | 1) => act(() => result.current.navigation.shift(step)) };
  }

  test("a period already seen shows up at once, and is not asked again", async () => {
    const { result, shift } = await open();
    shift(-1);
    await settle();
    expect(result.current.view?.total.value).toBe("560");

    shift(1);
    expect(result.current).toMatchObject({ view: { total: { value: "512" } }, outline: null, isLoading: false });

    await settle();
    expect(callsFor("2026-12")).toBe(1);
  });

  test("a period already seen, but old, is asked again half a second after the last arrow", async () => {
    const { result, shift } = await open();
    shift(-1);
    await pass(2 * 60_000);

    shift(1);
    expect(result.current.view?.total.value).toBe("512");
    await pass(499);
    expect(callsFor("2026-12")).toBe(1);
    await pass(1);
    expect(callsFor("2026-12")).toBe(2);
  });

  test("a new period waits with the outline of the old one", async () => {
    const { result, shift } = await open();
    api.set("getGeneration", "pending");
    shift(-1);

    const waiting = { heading: { title: "Novembro de 2026" }, view: null, isLoading: true, error: null, outline: { total: { value: "" } } };
    expect(result.current).toMatchObject(waiting);
    expect(ratiosOf(result.current.outline)).toEqual([...Array<number>(29).fill(0), null, null]);

    await settle();
    expect(result.current).toMatchObject(waiting);
    expect(callsFor("2026-11")).toBe(1);
  });

  test("going back before the answer shows the first period at once", async () => {
    const { result, shift } = await open();
    api.set("getGeneration", "pending");
    shift(-1);
    await settle();

    shift(1);

    expect(result.current).toMatchObject({ view: { total: { value: "512" } }, outline: null, isLoading: false });
  });

  test("an error has no outline, and is only of its period", async () => {
    const { result, shift } = await open();
    api.set("getGeneration", { status: 502, problem: "solarman_unavailable" });
    shift(-1);
    await settle();
    expect(result.current).toMatchObject({ view: null, outline: null, isLoading: false, error: { code: "solarman_unavailable" } });

    shift(1);
    expect(result.current).toMatchObject({ view: { total: { value: "512" } }, error: null });
    await settle();

    shift(-1);
    expect(result.current).toMatchObject({ view: null, outline: { total: { value: "" } }, isLoading: true, error: null });
  });

  test("the first load has no outline to show", () => {
    api.set("getGeneration", "pending");
    const { result } = render(useBrowsing);

    expect(result.current).toMatchObject({ view: null, outline: null, isLoading: true });
  });

  test("each change comes from its side, and the same period does not move", async () => {
    const { result, shift } = await open();
    const first = result.current.turn;
    await pass(6 * 60_000);
    expect(result.current.turn).toEqual(first);

    shift(-1);
    expect(result.current.turn).toMatchObject({ side: "left" });
    expect(result.current.turn.id).not.toBe(first.id);

    shift(1);
    expect(result.current.turn).toEqual({ id: first.id, side: "right" });

    act(() => result.current.navigation.select({ period: "day", date: "2026-12-14" }));
    expect(result.current.turn).toMatchObject({ side: "left" });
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

describe("inverter", () => {
  const useView = () => useInverterView(usePlantSituation());
  const failure = { status: 502, problem: "solarman_unavailable" };

  test("waits for the inverter and for the plant", async () => {
    const { result } = render(useView);
    expect(result.current).toMatchObject({ view: null, error: null, isLoading: true });
    await pass(0);

    expect(result.current).toMatchObject({ view: { subtitle: "Bedin Solar on-grid · gerando normalmente" }, error: null, isLoading: false });
  });

  test("a failure without data is an error", async () => {
    api.set("getInverter", failure);
    const { result } = render(useView);
    await pass(0);

    expect(result.current).toMatchObject({ view: null, error: { code: "solarman_unavailable" }, isLoading: false });
  });

  test("a failure with data says when the data was read", async () => {
    const { result } = render(useView);
    await pass(0);
    expect(result.current.view?.output.note).toBeNull();

    api.set("getInverter", failure);
    await pass(6 * 60_000);

    expect(result.current).toMatchObject({ view: { output: { note: "Última leitura 13:50" } }, error: null });
  });

  test("without the plant there is nothing to wait for", async () => {
    api.set("getOverview", failure);
    const { result } = render(useView);
    await pass(0);

    expect(result.current).toMatchObject({ view: null, error: null, isLoading: false });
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

  test("the server that goes away later is not connected anymore, and comes back", async () => {
    const { result } = render(() => useAccount());
    await pass(0);
    expect(result.current.server).toBe("Conectado");

    api.set("getOverview", "offline");
    await pass(6 * 60_000);
    expect(result.current).toMatchObject({ email: "me@example.com", server: "Fora do ar", summary: "Servidor fora do ar" });

    api.set("getOverview", { body: buildOverview() });
    await pass(6 * 60_000);
    expect(result.current.server).toBe("Conectado");
  });
});
