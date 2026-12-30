import { focusManager, onlineManager } from "@tanstack/react-query";
import { act, render as renderComponent, renderHook } from "@testing-library/react";
import { useState, type PropsWithChildren } from "react";

import { AppError } from "../errors/app-error";
import type { PeriodSelection } from "../services/period-selection";
import { SessionProvider } from "../session/session-provider";
import type { TokenStore } from "../session/token-store";
import { buildGeneration, buildOverview, buildSettings, installFakeApi, NOW, type FakeApi } from "../testing";

import { useAlerts } from "./use-alerts";
import { useGeneration } from "./use-generation";
import { useInverter } from "./use-inverter";
import { useIsSlow } from "./use-is-slow";
import { useNow } from "./use-now";
import { useOverview } from "./use-overview";
import { usePeriodNavigation } from "./use-period-navigation";
import { usePlantSituation } from "./use-plant-situation";
import { useRefreshAll } from "./use-refresh-all";
import { useSettings } from "./use-settings";
import { useUpdateSettings } from "./use-update-settings";

const SECOND = 1000;
const MINUTE = 60 * SECOND;

let api: FakeApi;

beforeEach(() => {
  jest.useFakeTimers({ now: NOW });
  api = installFakeApi();
});
afterEach(() => {
  api.restore();
  jest.useRealTimers();
});

const buildStore = (token: string | null): TokenStore => ({ read: async () => token, save: async () => {}, clear: async () => {} });

function SignedIn({ children }: PropsWithChildren) {
  return (
    <SessionProvider apiUrl="http://api" client="mobile" tokenStore={buildStore("saved")}>
      {children}
    </SessionProvider>
  );
}

function SignedOut({ children }: PropsWithChildren) {
  return (
    <SessionProvider apiUrl="http://api" client="mobile" tokenStore={buildStore(null)}>
      {children}
    </SessionProvider>
  );
}

const render = <T, P>(hook: (props: P) => T, initialProps?: P) => renderHook(hook, { wrapper: SignedIn, initialProps });
const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

describe("queries", () => {
  test("a read that cannot reach the server is tried once more", async () => {
    api.set("getOverview", "offline");
    const { result } = render(() => useOverview());

    await pass(10 * SECOND);

    expect(result.current.error).toMatchObject({ code: "server_unreachable" });
    expect(api.count("getOverview")).toBe(2);
  });

  test("any other failure is not repeated", async () => {
    api.set("getOverview", { status: 502, problem: "solarman_unavailable" });
    const { result } = render(() => useOverview());

    await pass(10 * SECOND);

    expect(result.current.error).toBeInstanceOf(AppError);
    expect(api.count("getOverview")).toBe(1);
  });

  test("a change is never repeated", async () => {
    api.set("updateSettings", "offline");
    const { result } = render(() => useUpdateSettings());
    await pass(0);

    act(() => result.current.mutate({ tariffPerKwh: 1, refreshIntervalMinutes: 5 }));
    await pass(10 * SECOND);

    expect(result.current.error).toMatchObject({ code: "server_unreachable" });
    expect(api.count("updateSettings")).toBe(1);
  });

  test("the data of the moment is read again at the interval of the settings", async () => {
    const { result } = render(() => ({
      overview: useOverview(),
      inverter: useInverter(),
      alerts: useAlerts(),
      update: useUpdateSettings(),
    }));
    await pass(0);
    expect(result.current.overview.data).toBeDefined();

    await pass(5 * MINUTE + SECOND);
    expect([api.count("getOverview"), api.count("getInverter"), api.count("getAlerts")]).toEqual([2, 2, 2]);

    act(() => result.current.update.mutate({ tariffPerKwh: 0.95, refreshIntervalMinutes: 15 }));
    await pass(SECOND);
    const before = api.count("getInverter");
    await pass(14 * MINUTE);
    expect(api.count("getInverter")).toBe(before);
    await pass(2 * MINUTE);
    expect(api.count("getInverter")).toBe(before + 1);
  });

  test("the last data stays after a failure, and the failure goes away when the server is back", async () => {
    const { result } = render(() => useOverview());
    await pass(0);
    api.set("getOverview", "offline");

    await pass(5 * MINUTE + 5 * SECOND);
    expect(result.current.data?.power.powerKw).toBe(3.42);
    expect(result.current.error).toMatchObject({ code: "server_unreachable" });

    api.set("getOverview", { body: buildOverview() });
    await pass(5 * MINUTE + 5 * SECOND);
    expect(result.current.error).toBeNull();
  });

  test("a new tariff shows up at once, and the savings are read again", async () => {
    const { result } = render(() => ({
      settings: useSettings(),
      overview: useOverview(),
      generation: useGeneration({ period: "month", date: "2026-12" }),
      update: useUpdateSettings(),
    }));
    await pass(0);

    act(() => result.current.update.mutate({ tariffPerKwh: 1.1, refreshIntervalMinutes: 5 }));
    await pass(SECOND);

    expect(result.current.settings.data).toEqual(buildSettings({ tariffPerKwh: 1.1 }));
    expect([api.count("getSettings"), api.count("getOverview"), api.count("getGeneration")]).toEqual([1, 2, 2]);
  });

  test("refreshing reads what is on the screen, whatever its age", async () => {
    const { result } = render(() => ({ overview: useOverview(), all: useRefreshAll() }));
    await pass(0);
    expect(result.current.all.isRefreshing).toBe(false);

    act(() => result.current.all.refresh());
    expect(result.current.all.isRefreshing).toBe(true);
    await pass(0);

    expect(result.current.all.isRefreshing).toBe(false);
    expect(api.count("getOverview")).toBe(2);
    expect(api.count("getInverter")).toBe(0);
  });

  test("a device without internet still reads from the server of the house", async () => {
    onlineManager.setOnline(false);
    const { result } = render(() => useOverview());
    await pass(0);
    onlineManager.setOnline(true);

    expect(result.current.data).toBeDefined();
  });

  test("nothing is read before the session opens", async () => {
    const { result } = renderHook(() => useOverview(), { wrapper: SignedOut });
    await pass(20 * MINUTE);

    expect(result.current.fetchStatus).toBe("idle");
    expect(api.calls).toEqual([]);
  });
});

test("another screen reuses what has less than a minute", async () => {
  const session = (isOpen: boolean) => <SignedIn>{isOpen && <OverviewScreen />}</SignedIn>;
  const { rerender } = renderComponent(session(true));
  await pass(0);

  rerender(session(false));
  await pass(50 * SECOND);
  rerender(session(true));
  await pass(0);
  expect(api.count("getOverview")).toBe(1);

  rerender(session(false));
  await pass(20 * SECOND);
  rerender(session(true));
  await pass(0);
  expect(api.count("getOverview")).toBe(2);
});

function OverviewScreen() {
  useOverview();
  return null;
}

describe("generation", () => {
  const month: PeriodSelection = { period: "month", date: "2026-12" };

  test("a new period never shows the data of the previous one", async () => {
    const { result, rerender } = render((selection: PeriodSelection) => useGeneration(selection), month);
    await pass(0);
    expect(result.current.data?.totalKwh).toBe(512);
    api.set("getGeneration", "pending");

    rerender({ period: "month", date: "2026-11" });

    expect(result.current.data).toBeUndefined();
  });

  test("only the current period is read again by itself", async () => {
    api.set("getGeneration", ({ params }) => ({ body: buildGeneration("month", { date: `${String(params.date)}-01` }) }));
    const { rerender } = render((selection: PeriodSelection) => useGeneration(selection), month);
    await pass(5 * MINUTE + SECOND);
    expect(api.count("getGeneration")).toBe(2);

    rerender({ period: "month", date: "2026-11" });
    await pass(20 * MINUTE);
    expect(api.count("getGeneration")).toBe(3);
  });
});

describe("usePeriodNavigation", () => {
  const start = () =>
    renderHook(() => {
      const [selection, setSelection] = useState<PeriodSelection>({ period: "day", date: "2026-12-29" });
      return usePeriodNavigation({ selection, onOpen: setSelection });
    });

  test("the arrows move at once, and settle after half a second without a press", async () => {
    const { result } = start();
    const settled: (string | null)[] = [];

    for (let press = 0; press < 3; press++) {
      act(() => result.current.shift(-1));
      await pass(400);
      settled.push(result.current.settled.date);
    }
    expect(result.current.selection.date).toBe("2026-12-26");
    expect(settled).toEqual(["2026-12-29", "2026-12-29", "2026-12-29"]);

    await pass(100);
    expect(result.current.settled.date).toBe("2026-12-26");
  });

  test("choosing a period does not wait, and forgets the arrows", async () => {
    const { result } = start();
    act(() => result.current.shift(-1));

    act(() => result.current.select({ period: "year", date: "2026" }));
    expect(result.current.settled).toEqual({ period: "year", date: "2026" });

    await pass(SECOND);
    expect(result.current.settled).toEqual({ period: "year", date: "2026" });
    expect(result.current.selection).toEqual({ period: "year", date: "2026" });
  });

  test("the app may tell the arrows from a choice", () => {
    const onOpen = jest.fn();
    const onMove = jest.fn();
    const { result } = renderHook(() =>
      usePeriodNavigation({ selection: { period: "month", date: "2026-12" }, onOpen, onMove }),
    );

    act(() => result.current.shift(-1));
    act(() => result.current.select({ period: "year", date: "2026" }));

    expect(onMove.mock.calls).toEqual([[{ period: "month", date: "2026-11" }]]);
    expect(onOpen.mock.calls).toEqual([[{ period: "year", date: "2026" }]]);
  });
});

describe("usePlantSituation", () => {
  test("describes the overview as the time goes by", async () => {
    const { result } = render(() => usePlantSituation());
    expect(result.current).toMatchObject({ isLoading: true, situation: null, error: null });

    await pass(0);
    expect(result.current.situation?.status.detail).toBe("atualizado há 3 min");
    expect(result.current.isLoading).toBe(false);

    await pass(2 * MINUTE);
    expect(result.current.situation?.status.detail).toBe("atualizado há 5 min");
  });

  test("without any data, there is only the error, and trying again", async () => {
    api.set("getOverview", "offline");
    const { result } = render(() => usePlantSituation());
    await pass(10 * SECOND);
    expect(result.current).toMatchObject({ situation: null, isLoading: false, error: { code: "server_unreachable" } });

    api.set("getOverview", { body: buildOverview() });
    act(() => result.current.retry());
    await pass(0);

    expect(result.current).toMatchObject({ situation: { kind: "generating" }, error: null });
  });

  test("with data, a failure becomes the notice", async () => {
    const { result } = render(() => usePlantSituation());
    await pass(0);
    api.set("getOverview", "offline");
    await pass(5 * MINUTE + 5 * SECOND);

    expect(result.current.situation).toMatchObject({ kind: "server_unreachable", outdated: true });
  });
});

describe("coming back to the app", () => {
  const leave = () => act(() => focusManager.setFocused(false));
  const comeBack = () => act(() => focusManager.setFocused(true));
  afterEach(() => focusManager.setFocused(undefined));

  test("the time is the one of now at once, because the timers stop with the app", () => {
    const { result } = renderHook(() => useNow());
    leave();
    const nextMorning = new Date("2026-12-30T08:00:00-03:00");
    jest.setSystemTime(nextMorning);
    comeBack();

    expect(result.current).toEqual(nextMorning);
  });

  test("the numbers of yesterday are not of now while the new ones do not come", async () => {
    const { result } = render(() => usePlantSituation());
    await pass(0);
    leave();
    jest.setSystemTime(new Date("2026-12-30T08:00:00-03:00"));
    api.set("getOverview", "pending");
    comeBack();
    await pass(0);

    expect(result.current.situation).toMatchObject({ kind: "updating", outdated: true });
    expect(api.count("getOverview")).toBe(2);
  });
});

test("useNow follows the clock", async () => {
  const { result } = renderHook(() => useNow());
  await pass(MINUTE);

  expect(result.current.getTime() - NOW.getTime()).toBeGreaterThanOrEqual(30 * SECOND);
});

test("useIsSlow waits for 10 seconds, and starts again on a new wait", async () => {
  const { result, rerender } = renderHook((isLoading: boolean) => useIsSlow(isLoading), { initialProps: true });
  await pass(9_900);
  expect(result.current).toBe(false);
  await pass(200);
  expect(result.current).toBe(true);

  rerender(false);
  expect(result.current).toBe(false);
  rerender(true);
  expect(result.current).toBe(false);
});
