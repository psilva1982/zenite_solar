import { userEvent } from "@testing-library/react-native";
import { getLastNotificationResponse } from "expo-notifications";
import { act, screen, testRouter } from "expo-router/testing-library";
import { Alert, type AlertButton } from "react-native";

import { buildOverview, type FakeApi } from "@zenite/core/testing";

import { tapNotice, tellTap } from "@/testing/fake-phone";
import { openApp, pass, press } from "@/testing/open-app";

const DAY = { period: "day", date: "2026-12-28" };
const MONTH = { period: "month", date: "2026-11" };

/** What the package gives for a notice without data: the fields of the message of Firebase. */
const NO_DATA = { title: "Entre de novo no Zênite", channelId: "access", tag: "access" };

afterEach(() => jest.restoreAllMocks());

/** Taps a notice with the app open. */
async function tap(...notice: Parameters<typeof tapNotice>) {
  await act(async () => tapNotice(...notice));
  await pass(0);
}

async function signIn() {
  await userEvent.type(screen.getByLabelText("E-mail"), "me@example.com");
  await userEvent.type(screen.getByLabelText("Senha"), "secret");
  await press("Entrar");
  await pass(1000);
}

async function signOut() {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await press("Sair deste aparelho");
  const [, , buttons] = alert.mock.lastCall as [string, string, AlertButton[]];
  await act(async () => buttons.find(({ text }) => text === "Sair")?.onPress?.());
  await pass(0);
}

/** The periods read, in order. The total does not count: the history always needs it, for the first year. */
const periodsRead = (api: FakeApi) =>
  api.calls
    .filter(({ operation, params }) => operation === "getGeneration" && params.period !== "total")
    .map(({ params }) => params);

function expectHistory(title: string, period: "Dia" | "Mês") {
  expect(screen).toHavePathname("/history");
  expect(screen.getByText(title)).toBeOnTheScreen();
  expect(screen.getByRole("button", { name: period })).toBeSelected();
}

const expectDay = () => expectHistory("28 de dezembro de 2026", "Dia");
const expectMonth = () => expectHistory("Novembro de 2026", "Mês");
const expectCurrentMonth = () => expectHistory("Dezembro de 2026", "Mês");

describe("with the app closed", () => {
  test.each([
    ["the day", DAY, expectDay],
    ["the month", MONTH, expectMonth],
  ])("the notice of %s opens it, and nothing else is read", async (_, data, expectPeriod) => {
    tapNotice(data);

    const api = await openApp();
    await pass(1000);

    expectPeriod();
    expect(periodsRead(api)).toEqual([data]);
  });

  test("the package tells the same tap again later, and nothing happens", async () => {
    const opening = tapNotice(DAY);
    await openApp();
    await press("Início", "link");

    await act(async () => tellTap(opening));
    await pass(0);

    expect(screen).toHavePathname("/");
  });
});

describe("with the app open", () => {
  test.each([
    ["the day", DAY, expectDay],
    ["the month", MONTH, expectMonth],
  ])("in another tab, the notice of %s opens it", async (_, data, expectPeriod) => {
    const api = await openApp({ url: "/inverter" });

    await tap(data);
    await pass(1000);

    expectPeriod();
    expect(periodsRead(api)).toEqual([data]);
  });

  test("in the alerts, it leaves nothing behind", async () => {
    await openApp();
    await press("Alertas", "button");

    await tap(DAY);

    expectDay();
    await testRouter.back("/");
    expect(screen.getAllByTestId("glow", { includeHiddenElements: true })).toHaveLength(1);
  });

  test("the history changes from another period to the one of the notice, on the screen or behind another tab", async () => {
    await openApp({ url: "/history" });
    await press("Ano");
    await tap(DAY);
    expectDay();

    await press("Inversor", "link");
    await tap(MONTH);
    expectMonth();
  });

  test("an arrow pressed right before does not win over the notice", async () => {
    const api = await openApp({ url: "/history" });
    await press("Mês anterior");
    await pass(100);

    await tap(DAY);
    expect(periodsRead(api).at(-1)).toEqual(DAY);
    await pass(1000);

    expectDay();
    expect(periodsRead(api).at(-1)).toEqual(DAY);
  });
});

describe("after the notice", () => {
  test("the period buttons and the arrows work", async () => {
    await openApp();
    await tap(DAY);

    await press("Dia anterior");
    await pass(1000);
    expectHistory("27 de dezembro de 2026", "Dia");
    await press("Mês");
    await pass(1000);
    expectCurrentMonth();
  });

  test("a second tap opens the period again, even if the API sent the same notice twice", async () => {
    await openApp();
    await tap(DAY, "daily-2026-12-28");
    await press("Mês");
    expectCurrentMonth();

    await tap(DAY, "daily-2026-12-28");

    expectDay();
  });

  test("the bar keeps the period that the person chose", async () => {
    await openApp();
    await tap(DAY);
    await press("Mês");

    for (const name of ["Início", "Histórico"]) await press(name, "link");
    expectCurrentMonth();

    await press("Histórico", "link");
    expectCurrentMonth();
  });

  test("a new login does not open it again", async () => {
    tapNotice(DAY);
    await openApp();
    await press("Ajustes", "link");
    await signOut();

    await signIn();
    expect(screen).toHavePathname("/");
    await press("Histórico", "link");

    expectCurrentMonth();
  });
});

describe("a notice without a period to open", () => {
  test.each([
    ["an unknown period", { period: "week", date: "2026-12-28" }],
    ["a date in the future", { period: "day", date: "2026-12-30" }],
    ["values that are not text", { period: 1, date: null }],
  ])("with %s, it opens the current month", async (_, data) => {
    await openApp();

    await tap(data);

    expectCurrentMonth();
  });

  test.each([
    ["closed", () => tapNotice(NO_DATA), "/"],
    ["open", () => {}, "/inverter"],
  ])("without data and with the app %s, it changes nothing", async (_, before, url) => {
    before();
    await openApp({ url });

    await tap(NO_DATA);

    expect(screen).toHavePathname(url);
    expect(getLastNotificationResponse()).toBeNull();
  });
});

test("a link that repeats the parameters means nothing, and does not stop the app", async () => {
  await openApp({ url: "/history?period=day&period=day&date=2026-12-28&notice=a&notice=b" });

  expectCurrentMonth();
});

describe("without a session", () => {
  const expectLogin = () => {
    expect(screen).toHavePathname("/sign-in");
    expect(screen.getByLabelText("Senha")).toBeOnTheScreen();
  };

  async function expectHomeAfterLogin() {
    await signIn();
    expect(screen).toHavePathname("/");
    expect(screen.getByText("Minha usina")).toBeOnTheScreen();
  }

  test("the notice opens the login, and then the app follows to Início", async () => {
    tapNotice(DAY);
    await openApp({ token: null });

    expectLogin();
    await expectHomeAfterLogin();
  });

  test("the same with the login already open", async () => {
    await openApp({ token: null });
    await tap(DAY);

    expectLogin();
    await expectHomeAfterLogin();
  });

  test("the same if the session ended while the app was closed", async () => {
    tapNotice(DAY);
    const api = await openApp({ replies: { getOverview: { status: 401, problem: "session_expired" } } });
    await pass(1000);
    expectLogin();
    api.set("getOverview", { body: buildOverview() });

    await expectHomeAfterLogin();
    await press("Histórico", "link");
    expectCurrentMonth();
  });
});

test("the other platforms have the same function, which does nothing", () => {
  const android = jest.requireActual<object>("./notice-tap.android.ts");
  const others = jest.requireActual<typeof import("./notice-tap")>("./notice-tap.ts");
  expect(Object.keys(others).sort()).toEqual(Object.keys(android).sort());
  const onTap = jest.fn();
  tapNotice(DAY);

  others.watchNoticeTaps(onTap)();

  expect(onTap).not.toHaveBeenCalled();
  expect(getLastNotificationResponse).not.toHaveBeenCalled();
});
