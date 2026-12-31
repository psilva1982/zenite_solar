import type * as Notifications from "expo-notifications";

import { foreground, permissions, phone, readDeviceToken } from "../src/testing/fake-phone";

export const AndroidImportance = { DEFAULT: 5 };

export const setNotificationHandler = jest.fn((handler: Notifications.NotificationHandler | null) => {
  foreground.handler = handler;
});

export const setNotificationChannelAsync = jest.fn(async (id: string, channel: Notifications.NotificationChannelInput) => {
  phone.channels.set(id, channel);
  return null;
});

export const getPermissionsAsync = jest.fn(async () => phone.permission);

export const requestPermissionsAsync = jest.fn(async () => {
  if (phone.permission !== permissions.unanswered) return phone.permission;
  if (phone.answer === "nothing") return new Promise<never>(() => {});
  if (phone.answer === "accept") {
    phone.permission = permissions.granted;
  } else {
    phone.refusals += 1;
    // Android does not show the question again after two.
    if (phone.refusals === 2) phone.permission = permissions.blocked;
  }
  return phone.permission;
});

export const addPushTokenListener = jest.fn((listener: Notifications.PushTokenListener) => {
  const { tokenListeners } = phone;
  tokenListeners.add(listener);
  return { remove: () => tokenListeners.delete(listener) };
});

export const getExpoPushTokenAsync = jest.fn(
  async ({ projectId, devicePushToken }: Notifications.ExpoPushTokenOptions = {}) => {
    // Without the token of the device, the package asks Firebase for it, and that alone calls the listeners.
    const deviceToken = devicePushToken?.data ?? readDeviceToken();
    if (!projectId) throw new Error('No "projectId" found.');
    if (!phone.isOnline) throw new Error("Error encountered while fetching Expo token");
    phone.linkedToken = deviceToken;
    phone.isAutoRegistered = true;
    return { type: "expo", data: phone.expoToken };
  },
);

export const setAutoServerRegistrationEnabledAsync = jest.fn(async (isEnabled: boolean) => {
  phone.isAutoRegistered = isEnabled;
});

export const unregisterForNotificationsAsync = jest.fn(async () => {
  if (phone.deviceToken === null) return;
  // Firebase erases the token in its server, and only then in the phone.
  if (!phone.isOnline) throw new Error("SERVICE_NOT_AVAILABLE");
  phone.deviceToken = null;
});

export const getLastNotificationResponse = jest.fn(() => phone.lastTap);

export const clearLastNotificationResponse = jest.fn(() => {
  phone.lastTap = null;
});

export const addNotificationResponseReceivedListener = jest.fn(
  (listener: (tap: Notifications.NotificationResponse) => void) => {
    const { tapListeners } = phone;
    tapListeners.add(listener);
    return { remove: () => tapListeners.delete(listener) };
  },
);
