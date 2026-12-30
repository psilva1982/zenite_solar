import { AppError } from "../errors/app-error";
import { buildOverview, installFakeApi, type FakeApi, type FakeReply } from "../testing";

import * as plant from "./plant-repository";
import * as pushDevice from "./push-device-repository";
import * as sessions from "./session-repository";
import * as settings from "./settings-repository";

let api: FakeApi;

beforeEach(() => {
  api = installFakeApi();
});
afterEach(() => api.restore());

const failure = async (promise: Promise<unknown>): Promise<AppError> => {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  if (!(error instanceof AppError)) throw new Error(`expected an AppError, got ${String(error)}`);
  return error;
};

test("a valid answer passes", async () => {
  await expect(plant.fetchOverview()).resolves.toMatchObject({ power: { powerKw: 3.42 } });
  await expect(plant.fetchInverter()).resolves.toMatchObject({ temperatureC: 46 });
  await expect(plant.fetchAlerts()).resolves.toMatchObject({ month: "2026-12" });
  await expect(settings.fetchSettings()).resolves.toMatchObject({ tariffPerKwh: 0.95 });
  await expect(sessions.fetchCurrentSession()).resolves.toMatchObject({ email: "me@example.com" });
  await expect(sessions.closeSession()).resolves.toBeUndefined();
});

test("the period goes in the address, and the total has no date", async () => {
  await plant.fetchGeneration({ period: "month", date: "2026-11" });
  await plant.fetchGeneration({ period: "total", date: null });

  expect(api.calls.map(({ params }) => params)).toEqual([{ period: "month", date: "2026-11" }, { period: "total" }]);
});

test("an answer out of the contract means an outdated app", async () => {
  const { power: _, ...withoutPower } = buildOverview();
  api.set("getOverview", { body: withoutPower });

  expect((await failure(plant.fetchOverview())).code).toBe("outdated_app");
});

test("a new field in the answer is not an error", async () => {
  api.set("getOverview", { body: { ...buildOverview(), novelty: 1 } });

  await expect(plant.fetchOverview()).resolves.toMatchObject({ status: "generating" });
});

test.each<[string, FakeReply, string, number | null]>([
  ["refused connection", "offline", "server_unreachable", null],
  ["timeout", "timeout", "server_unreachable", null],
  ["Solarman down", { status: 502, problem: "solarman_unavailable" }, "solarman_unavailable", 502],
  ["no quota", { status: 503, problem: "quota_exhausted" }, "quota_exhausted", 503],
  ["ended session", { status: 401, problem: "session_expired" }, "session_expired", 401],
  ["internal error", { status: 500, problem: "internal_error" }, "server_error", 500],
  ["unknown code", { status: 418, problem: "teapot" }, "server_error", 418],
  ["proxy page", { status: 502, body: "<html>Bad Gateway</html>" }, "server_error", 502],
  ["success with a page", { status: 200, body: "<html>Login do Wi-Fi</html>" }, "outdated_app", null],
])("%s", async (_, reply, code, status) => {
  api.set("getOverview", reply);

  expect(await failure(plant.fetchOverview())).toMatchObject({ code, status });
});

test("a cancelled request is not a failure of the server", async () => {
  api.set("getOverview", "pending");
  const controller = new AbortController();
  const request = plant.fetchOverview(controller.signal);
  controller.abort();

  await expect(request).rejects.not.toBeInstanceOf(AppError);
});

test("sends the push token of the phone", async () => {
  await expect(pushDevice.savePushDevice("ExponentPushToken[a]")).resolves.toBeUndefined();

  expect(api.calls).toMatchObject([{ operation: "registerPushDevice", body: { pushToken: "ExponentPushToken[a]" } }]);
});

test("a server without notices is an error of the app", async () => {
  api.set("registerPushDevice", { status: 404, problem: "not_found" });

  expect(await failure(pushDevice.savePushDevice("ExponentPushToken[a]"))).toMatchObject({ code: "server_error", status: 404 });
});

test("the login says which kind of app it is", async () => {
  await expect(sessions.openSession({ email: "me@example.com", password: "secret", client: "mobile" })).resolves.toMatchObject({
    token: "new-token",
  });
  expect(api.calls[0]?.body).toEqual({ email: "me@example.com", password: "secret", client: "mobile" });
});

test("a mobile login without a token is out of the contract", async () => {
  api.set("createSession", { status: 201, body: { token: null, expiresAt: "2027-02-27T13:53:00-03:00" } });

  expect((await failure(sessions.openSession({ email: "me@example.com", password: "x", client: "mobile" }))).code).toBe("outdated_app");
  await expect(sessions.openSession({ email: "me@example.com", password: "x", client: "web" })).resolves.toBeDefined();
});

test("tells a blocked login from too many attempts in a minute", async () => {
  api.set("createSession", { status: 429, problem: "login_blocked" });

  const error = await failure(sessions.openSession({ email: "me@example.com", password: "x", client: "web" }));

  expect([error.code, error.status]).toEqual(["login_blocked", 429]);
});

test("the error of a login does not carry the password", async () => {
  api.set("createSession", { status: 401, problem: "invalid_credentials" });

  const error = await failure(sessions.openSession({ email: "me@example.com", password: "hunter2", client: "web" }));

  expect(error.code).toBe("invalid_credentials");
  const seen = [JSON.stringify(error), String(error), error.stack, ...Object.getOwnPropertyNames(error).map((key) => JSON.stringify(Reflect.get(error, key)))];
  expect(seen.join(" ")).not.toContain("hunter2");
  expect(error.cause).toBeUndefined();
});
