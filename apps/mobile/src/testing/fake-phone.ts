import type * as Notifications from "expo-notifications";

/**
 * What expo-notifications answers on Android. On Android 13 and newer, an app that never asked and one refused once get
 * the same answer: "denied", and it can ask again.
 */
export const permissions = {
  unanswered: { status: "denied", canAskAgain: true, granted: false, expires: "never" },
  granted: { status: "granted", canAskAgain: true, granted: true, expires: "never" },
  /** Refused twice, or turned off in the settings of Android 12 and older. */
  blocked: { status: "denied", canAskAgain: false, granted: false, expires: "never" },
} as const;

interface FakePhone {
  permission: (typeof permissions)[keyof typeof permissions];
  /** What the person does with the question. "nothing" leaves it on the screen. */
  answer: "accept" | "refuse" | "nothing";
  refusals: number;
  channels: Map<string, Notifications.NotificationChannelInput>;
  tokenListeners: Set<Notifications.PushTokenListener>;
  isOnline: boolean;
  /** What Firebase gave to the app. Null before the first one, and after it is erased. */
  deviceToken: string | null;
  /** The device token that Expo sends the notices to. */
  linkedToken: string | null;
  expoToken: string;
  /** Saved in the phone. With it, the package links the phone to Expo again by itself at the next start. */
  isAutoRegistered: boolean;
}

/** It starts with the notices blocked, so that the tests of the other screens do not see them. */
const createPhone = (): FakePhone => ({
  permission: permissions.blocked,
  answer: "accept",
  refusals: 0,
  channels: new Map(),
  tokenListeners: new Set(),
  isOnline: true,
  deviceToken: null,
  linkedToken: null,
  expoToken: "ExponentPushToken[test]",
  isAutoRegistered: false,
});

/** The state of the mock of expo-notifications. */
export const phone = createPhone();

/** Apart from the phone, because the app sets it once, when it starts, and all the tests of a file use the same app. */
export const foreground: { handler: Notifications.NotificationHandler | null } = { handler: null };

export function resetPhone(): void {
  Object.assign(phone, createPhone());
}

/** Whether a notice of the API gets to the phone. An erased token gets nothing. */
export const getsNotices = (): boolean => phone.deviceToken !== null && phone.deviceToken === phone.linkedToken;

const tellListeners = (data: string) => phone.tokenListeners.forEach((listener) => listener({ type: "android", data }));

/** Firebase gives the app a token by itself. */
export function emitDeviceToken(data: string): void {
  phone.deviceToken = data;
  tellListeners(data);
}

let tokensGiven = 0;

/** The app asks for the token. Firebase answers with the one it has, or a new one, and tells the listeners either way. */
export function readDeviceToken(): string {
  if (!phone.deviceToken && !phone.isOnline) throw new Error("SERVICE_NOT_AVAILABLE");
  const token = (phone.deviceToken ??= `device-token-${(tokensGiven += 1)}`);
  setTimeout(() => tellListeners(token));
  return token;
}
