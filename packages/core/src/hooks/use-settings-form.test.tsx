import { act, renderHook } from "@testing-library/react";
import type { PropsWithChildren } from "react";

import { SessionProvider } from "../session/session-provider";
import { installFakeApi, NOW, type FakeApi } from "../testing";

import { useSettingsForm } from "./use-settings-form";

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

const pass = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

async function open() {
  const { result } = renderHook(() => useSettingsForm(), { wrapper: SignedIn });
  await pass(0);
  return result;
}

const updates = () => api.calls.filter(({ operation }) => operation === "updateSettings").map(({ body }) => body);

test("starts with what is saved", async () => {
  expect((await open()).current).toMatchObject({
    settings: { tariff: "0,95" },
    interval: { value: 5, errorText: null },
    tariff: { status: "idle", errorText: null },
  });
});

test("saves the tariff, and says so", async () => {
  const form = await open();

  act(() => form.current.tariff.save("1,02"));
  await pass(0);

  expect(updates()).toEqual([{ tariffPerKwh: 1.02, refreshIntervalMinutes: 5 }]);
  expect(form.current).toMatchObject({ settings: { tariff: "1,02" }, tariff: { status: "saved" } });
});

test("refuses what is not a tariff, until a good one is typed", async () => {
  const form = await open();

  act(() => form.current.tariff.save("abc"));
  expect(form.current.tariff).toMatchObject({ status: "error", errorText: "Digite um valor como 0,95." });
  expect(updates()).toEqual([]);

  act(() => form.current.tariff.save("1"));
  await pass(0);
  expect(form.current.tariff).toMatchObject({ status: "saved", errorText: null });
});

test("a failure belongs to the field that was being saved", async () => {
  api.set("updateSettings", "offline");
  const form = await open();

  act(() => form.current.interval.save(10));
  await pass(0);

  expect(form.current.interval).toMatchObject({ value: 5, errorText: "Não consegui falar com o servidor." });
  expect(form.current.tariff).toMatchObject({ status: "idle", errorText: null });
});

test("the chosen interval shows up before the answer", async () => {
  api.set("updateSettings", "pending");
  const form = await open();

  act(() => form.current.interval.save(10));
  await pass(0);

  expect(form.current.interval.value).toBe(10);
});

// Leaving the field by pressing an interval saves both at once.
test("two changes at once do not undo each other", async () => {
  const form = await open();

  act(() => {
    form.current.tariff.save("1,02");
    form.current.interval.save(15);
  });
  await pass(0);

  expect(updates().at(-1)).toEqual({ tariffPerKwh: 1.02, refreshIntervalMinutes: 15 });
  expect(form.current).toMatchObject({ settings: { tariff: "1,02" }, interval: { value: 15 } });
});

test("a failure to read is not a failure to save", async () => {
  api.set("getSettings", { status: 500, problem: "internal_error" });
  const form = await open();

  expect(form.current).toMatchObject({ settings: null, error: { code: "server_error" }, isLoading: false });
});
