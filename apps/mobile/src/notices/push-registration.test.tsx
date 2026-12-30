import { userEvent } from "@testing-library/react-native";
import Constants from "expo-constants";
import {
  AndroidImportance,
  getExpoPushTokenAsync,
  requestPermissionsAsync,
  setAutoServerRegistrationEnabledAsync,
  setNotificationChannelAsync,
  unregisterForNotificationsAsync,
  type Notification,
} from "expo-notifications";
import { act, screen } from "expo-router/testing-library";
import * as SecureStore from "expo-secure-store";
import { Alert, type AlertButton } from "react-native";

import { emitDeviceToken, foreground, getsNotices, permissions, phone } from "@/testing/fake-phone";
import { openApp, pass, press } from "@/testing/open-app";

const PROJECT_ID = "test-project";
const extra = Constants.expoConfig?.extra;

beforeEach(() => {
  Object.assign(Constants.expoConfig!, { extra: { eas: { projectId: PROJECT_ID } } });
});
afterEach(() => {
  Object.assign(Constants.expoConfig!, { extra });
  jest.restoreAllMocks();
});

type Options = Parameters<typeof openApp>[0];

/** Opens the app and waits for what it does by itself. */
async function open(options?: Options) {
  const api = await openApp(options);
  await pass(1000);
  return api;
}

/** Closes the app and opens it again. What is in the phone stays. */
async function reopen(options?: Options) {
  await screen.unmount();
  jest.clearAllMocks();
  return open(options);
}

async function signIn() {
  await userEvent.type(screen.getByLabelText("E-mail"), "me@example.com");
  await userEvent.type(screen.getByLabelText("Senha"), "secret");
  await press("Entrar");
  await pass(1000);
}

async function confirmSignOut() {
  const alert = jest.spyOn(Alert, "alert").mockImplementation(() => {});
  await press("Sair deste aparelho");
  const [, , buttons] = alert.mock.lastCall as [string, string, AlertButton[]];
  await act(async () => buttons.find(({ text }) => text === "Sair")?.onPress?.());
}

/** Whether the app still has to stop the notices of a person who left. */
const hasToStop = async () => (await SecureStore.getItemAsync("zenite.notices-to-stop")) !== null;

const registrations = (api: Awaited<ReturnType<typeof openApp>>) =>
  api.calls.filter(({ operation }) => operation === "registerPushDevice");

describe("permission", () => {
  test("a new install creates the channels, asks, and registers the phone", async () => {
    phone.permission = permissions.unanswered;

    const api = await open();

    expect(Object.fromEntries(phone.channels)).toEqual({
      daily: { name: "Produção do dia", importance: AndroidImportance.DEFAULT },
      monthly: { name: "Resumo do mês", importance: AndroidImportance.DEFAULT },
      access: { name: "Acesso ao Zênite", importance: AndroidImportance.DEFAULT },
    });
    const [asked] = jest.mocked(requestPermissionsAsync).mock.invocationCallOrder;
    const channels = jest.mocked(setNotificationChannelAsync).mock.invocationCallOrder;
    expect(Math.max(...channels)).toBeLessThan(asked!);
    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(registrations(api)[0]).toMatchObject({
      body: { pushToken: "ExponentPushToken[test]" },
      authorization: "Bearer saved",
    });
    expect(getExpoPushTokenAsync).toHaveBeenCalledWith({ projectId: PROJECT_ID });
  });

  test("already given, as on Android 12, it registers without asking", async () => {
    phone.permission = permissions.granted;

    const api = await open();

    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    expect(registrations(api)[0]?.body).toEqual({ pushToken: "ExponentPushToken[test]" });
  });

  test("blocked in the settings, it neither asks nor registers", async () => {
    phone.permission = permissions.blocked;

    const api = await open();

    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    expect(getExpoPushTokenAsync).not.toHaveBeenCalled();
    expect(registrations(api)).toEqual([]);
  });

  test("refused, it does not register, and the next opening does not ask", async () => {
    Object.assign(phone, { permission: permissions.unanswered, answer: "refuse" });
    const first = await open();
    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);

    const second = await reopen();

    // The phone still says that the app may ask.
    expect(phone.permission.canAskAgain).toBe(true);
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    expect([...registrations(first), ...registrations(second)]).toEqual([]);
  });

  test("refused and then given in the settings, the next opening registers", async () => {
    Object.assign(phone, { permission: permissions.unanswered, answer: "refuse" });
    await open();
    phone.permission = permissions.granted;

    const api = await reopen();

    expect(requestPermissionsAsync).not.toHaveBeenCalled();
    expect(registrations(api)[0]?.body).toEqual({ pushToken: "ExponentPushToken[test]" });
  });

  test("closed before the answer, it asks again", async () => {
    Object.assign(phone, { permission: permissions.unanswered, answer: "nothing" });
    await open();
    phone.answer = "accept";

    const api = await reopen();

    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(registrations(api)[0]?.body).toEqual({ pushToken: "ExponentPushToken[test]" });
  });

  test("without knowing whether the person already answered, it does not ask", async () => {
    phone.permission = permissions.unanswered;
    const read = jest.mocked(SecureStore.getItemAsync).getMockImplementation()!;
    jest.mocked(SecureStore.getItemAsync).mockImplementation(async (key) => {
      if (key === "zenite.notices-answered") throw new Error("keystore");
      return read(key);
    });

    await open();
    jest.mocked(SecureStore.getItemAsync).mockImplementation(read);

    expect(screen).toHavePathname("/");
    expect(requestPermissionsAsync).not.toHaveBeenCalled();
  });

  test("an answer that cannot be saved still registers the phone", async () => {
    phone.permission = permissions.unanswered;
    const save = jest.mocked(SecureStore.setItemAsync).getMockImplementation()!;
    jest.mocked(SecureStore.setItemAsync).mockImplementation(async (key, value) => {
      if (key === "zenite.notices-answered") throw new Error("keystore");
      return save(key, value);
    });

    const api = await open();
    jest.mocked(SecureStore.setItemAsync).mockImplementation(save);

    expect(registrations(api)[0]?.body).toEqual({ pushToken: "ExponentPushToken[test]" });
  });

  test("without a session nothing happens, and after the login it asks", async () => {
    phone.permission = permissions.unanswered;
    const api = await open({ token: null });
    expect(phone.channels.size).toBe(0);
    expect(phone.tokenListeners.size).toBe(0);
    expect(requestPermissionsAsync).not.toHaveBeenCalled();

    await signIn();

    expect(phone.channels.size).toBe(3);
    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(registrations(api)[0]).toMatchObject({
      body: { pushToken: "ExponentPushToken[test]" },
      authorization: "Bearer new-token",
    });
  });
});

describe("token of the phone", () => {
  test("a new one registers the phone again, without a loop", async () => {
    phone.permission = permissions.granted;
    const api = await open();
    // Reading the token already calls the listener once.
    expect(registrations(api)).toHaveLength(2);

    phone.expoToken = "ExponentPushToken[new]";
    emitDeviceToken("new-device-token");
    await pass(1000);

    expect(registrations(api)).toHaveLength(3);
    expect(registrations(api)[2]?.body).toEqual({ pushToken: "ExponentPushToken[new]" });
    expect(getExpoPushTokenAsync).toHaveBeenLastCalledWith({
      projectId: PROJECT_ID,
      devicePushToken: { type: "android", data: "new-device-token" },
    });
  });

  test("Firebase gives one before the person answers, and it is not registered", async () => {
    Object.assign(phone, { permission: permissions.unanswered, answer: "nothing" });
    const api = await open();

    emitDeviceToken("device-token");
    await pass(1000);

    expect(requestPermissionsAsync).toHaveBeenCalledTimes(1);
    expect(registrations(api)).toEqual([]);
  });
});

describe("a failure is silent", () => {
  const expectHome = () => {
    expect(screen).toHavePathname("/");
    expect(screen.getByText("Minha usina")).toBeOnTheScreen();
    expect(screen.queryByRole("alert")).toBeNull();
  };

  test.each([
    ["500", { status: 500, problem: "internal_error" }],
    ["404", { status: 404, problem: "not_found" }],
    ["401", { status: 401, problem: "session_expired" }],
    ["no connection", "offline" as const],
  ])("the API answers with %s", async (_, registerPushDevice) => {
    phone.permission = permissions.granted;

    const api = await open({ replies: { registerPushDevice } });

    expect(registrations(api)).not.toHaveLength(0);
    expectHome();
  });

  test("Expo gives no token", async () => {
    phone.permission = permissions.granted;
    jest.mocked(getExpoPushTokenAsync).mockRejectedValueOnce(new Error("no Google services"));

    const api = await open();

    expect(registrations(api)).toEqual([]);
    expectHome();
  });

  test("the app has no Expo project yet", async () => {
    phone.permission = permissions.granted;
    Object.assign(Constants.expoConfig!, { extra: { eas: {} } });

    const api = await open();

    expect(registrations(api)).toEqual([]);
    expectHome();
  });
});

describe("leaving", () => {
  test("stops the notices", async () => {
    phone.permission = permissions.granted;
    await open({ url: "/settings" });
    expect(getsNotices()).toBe(true);

    await confirmSignOut();
    await pass(0);

    expect(getsNotices()).toBe(false);
    expect(await hasToStop()).toBe(false);
  });

  test("the login appears even if the API and Firebase never answer", async () => {
    phone.permission = permissions.granted;
    jest.mocked(unregisterForNotificationsAsync).mockReturnValueOnce(new Promise(() => {}));
    await open({ url: "/settings", replies: { deleteCurrentSession: "pending", registerPushDevice: "pending" } });
    expect(phone.isAutoRegistered).toBe(true);

    await confirmSignOut();
    await pass(5000);

    expect(unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(phone.isAutoRegistered).toBe(false);
    expect(phone.tokenListeners.size).toBe(0);
    expect(screen).toHavePathname("/sign-in");
  });

  test("one step that fails does not stop the other", async () => {
    phone.permission = permissions.granted;
    jest.mocked(setAutoServerRegistrationEnabledAsync).mockRejectedValueOnce(new Error("storage"));
    await open({ url: "/settings" });

    await confirmSignOut();
    await pass(0);

    expect(unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(screen).toHavePathname("/sign-in");
  });

  test("Firebase that fails does not keep the phone linked to Expo", async () => {
    phone.permission = permissions.granted;
    jest.mocked(unregisterForNotificationsAsync).mockRejectedValueOnce(new Error("firebase"));
    await open({ url: "/settings" });

    await confirmSignOut();
    await pass(0);

    expect(phone.isAutoRegistered).toBe(false);
    expect(screen).toHavePathname("/sign-in");
  });

  test("the next login registers the phone again", async () => {
    phone.permission = permissions.granted;
    const api = await open({ url: "/settings" });
    await confirmSignOut();
    await pass(0);

    await signIn();

    expect(registrations(api).at(-1)?.authorization).toBe("Bearer new-token");
    expect(phone.isAutoRegistered).toBe(true);
  });

  test("a session that ended by itself keeps the phone, which gets the notice to sign in again", async () => {
    phone.permission = permissions.granted;

    await open({ replies: { getOverview: { status: 401, problem: "session_expired" } } });

    expect(screen).toHavePathname("/sign-in");
    expect(unregisterForNotificationsAsync).not.toHaveBeenCalled();
    expect(phone.tokenListeners.size).toBe(0);
    expect(await hasToStop()).toBe(false);

    await reopen({ token: null });

    expect(unregisterForNotificationsAsync).not.toHaveBeenCalled();
    expect(getsNotices()).toBe(true);
  });

  test("stops the notices even if it cannot save that it has to", async () => {
    phone.permission = permissions.granted;
    await open({ url: "/settings" });
    jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error("keystore"));

    await confirmSignOut();
    await pass(0);

    expect(getsNotices()).toBe(false);
    expect(screen).toHavePathname("/sign-in");
  });
});

describe("leaving without network", () => {
  /** The API keeps the session, and Firebase keeps the token. */
  async function signOutOffline() {
    phone.permission = permissions.granted;
    const api = await open({ url: "/settings", replies: { deleteCurrentSession: "offline" } });
    phone.isOnline = false;
    await confirmSignOut();
    await pass(5000);
    expect(screen).toHavePathname("/sign-in");
    return api;
  }

  test("the notices stop at the next opening with network", async () => {
    await signOutOffline();
    expect(unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(getsNotices()).toBe(true);

    phone.isOnline = true;
    await reopen({ token: null });

    expect(unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(getsNotices()).toBe(false);
    expect(await hasToStop()).toBe(false);

    await reopen({ token: null });

    expect(unregisterForNotificationsAsync).not.toHaveBeenCalled();
  });

  test("still without network, the next opening leaves it for later, and shows nothing", async () => {
    await signOutOffline();

    await reopen({ token: null });

    expect(unregisterForNotificationsAsync).toHaveBeenCalledTimes(1);
    expect(await hasToStop()).toBe(true);
    expect(screen).toHavePathname("/sign-in");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  test("a new login registers the phone, and the next openings keep it", async () => {
    const api = await signOutOffline();
    phone.isOnline = true;

    await signIn();

    expect(registrations(api).at(-1)?.authorization).toBe("Bearer new-token");
    expect(getsNotices()).toBe(true);
    expect(await hasToStop()).toBe(false);

    await reopen({ token: "new-token" });

    expect(unregisterForNotificationsAsync).not.toHaveBeenCalled();
    expect(getsNotices()).toBe(true);
  });

  test("a new login does not wait for a Firebase that never answers", async () => {
    jest.mocked(unregisterForNotificationsAsync).mockReturnValueOnce(new Promise(() => {}));
    const api = await signOutOffline();
    phone.isOnline = true;

    await signIn();

    expect(registrations(api).at(-1)?.authorization).toBe("Bearer new-token");
    expect(getsNotices()).toBe(true);
    expect(await hasToStop()).toBe(false);
  });

  test("Firebase that erases the token only after a new login does not leave the phone without notices", async () => {
    const unregister = jest.mocked(unregisterForNotificationsAsync).getMockImplementation()!;
    jest.mocked(unregisterForNotificationsAsync).mockImplementationOnce(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60_000));
      return unregister();
    });
    const api = await signOutOffline();
    phone.isOnline = true;
    await signIn();
    const { deviceToken } = phone;
    const before = registrations(api).length;

    await pass(60_000);

    expect(phone.deviceToken).not.toBe(deviceToken);
    expect(getsNotices()).toBe(true);
    expect(registrations(api).length).toBeGreaterThan(before);
    expect(registrations(api).at(-1)?.authorization).toBe("Bearer new-token");
    expect(await hasToStop()).toBe(false);
  });
});

test("with the app open, the notice shows the same", async () => {
  const behavior = await foreground.handler?.handleNotification({} as Notification);

  expect(behavior).toEqual({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false });
});

test("the other platforms have the same functions, which do nothing", async () => {
  const android = jest.requireActual<object>("./push-registration.android.ts");
  const others = jest.requireActual<typeof import("./push-registration")>("./push-registration.ts");
  expect(Object.keys(others).sort()).toEqual(Object.keys(android).sort());

  await others.registerPhone();
  await others.forgetPhone();
  await others.finishForgettingPhone();
  others.watchDeviceToken()();
  others.showNoticesWithAppOpen();

  expect(setNotificationChannelAsync).not.toHaveBeenCalled();
  expect(unregisterForNotificationsAsync).not.toHaveBeenCalled();
});
