import Constants from "expo-constants";
import {
  addPushTokenListener,
  AndroidImportance,
  getExpoPushTokenAsync,
  getPermissionsAsync,
  requestPermissionsAsync,
  setAutoServerRegistrationEnabledAsync,
  setNotificationChannelAsync,
  setNotificationHandler,
  unregisterForNotificationsAsync,
  type DevicePushToken,
} from "expo-notifications";
import { getItemAsync, setItemAsync } from "expo-secure-store";

import { savePushDevice } from "@zenite/core";

/** The API sends each notice to one of these. Android hides a notice of a channel that does not exist. */
const CHANNELS = { daily: "Produção do dia", monthly: "Resumo do mês", access: "Acesso ao Zênite" };

const ANSWERED_KEY = "zenite.notices-answered";

/** Asks for permission, only once, and tells the API where to send the notices of this session. */
export function registerPhone(): Promise<void> {
  return ignoreFailure(async () => {
    // Before the question: Android 13 only shows it to an app with channels.
    for (const [id, name] of Object.entries(CHANNELS)) {
      await setNotificationChannelAsync(id, { name, importance: AndroidImportance.DEFAULT });
    }
    if (await getPermission()) await savePhone();
  });
}

/** Stops the notices in the phone itself, because the server may not answer. */
export async function forgetPhone(): Promise<void> {
  await Promise.all([
    // Otherwise the package links the phone to Expo again at the next start, even without a session.
    ignoreFailure(() => setAutoServerRegistrationEnabledAsync(false)),
    ignoreFailure(unregisterForNotificationsAsync),
  ]);
}

/** Registers the phone again when Firebase changes its token. Returns how to stop. */
export function watchDeviceToken(): () => void {
  const subscription = addPushTokenListener((deviceToken) => {
    void ignoreFailure(async () => {
      // Firebase gives the first token by itself, maybe before the person answers.
      if ((await getPermissionsAsync()).granted) await savePhone(deviceToken);
    });
  });
  return () => subscription.remove();
}

export function showNoticesWithAppOpen(): void {
  setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

/**
 * Android gives the same answer to an app that never asked and to one refused once, so the app remembers that the person
 * answered. Who refused can still turn the notices on in the settings of the phone.
 */
async function getPermission(): Promise<boolean> {
  const { granted, canAskAgain } = await getPermissionsAsync();
  if (granted || !canAskAgain || (await getItemAsync(ANSWERED_KEY))) return granted;

  const answer = await requestPermissionsAsync();
  // If it cannot be saved, the app asks once more, and Android does not show a third question.
  await ignoreFailure(() => setItemAsync(ANSWERED_KEY, "true"));
  return answer.granted;
}

/** Inside the listener, the token has to come from it: without one, the package asks Firebase, which calls the listener again. */
async function savePhone(devicePushToken?: DevicePushToken): Promise<void> {
  const projectId: string | undefined = Constants.expoConfig?.extra?.eas?.projectId;
  const { data } = await getExpoPushTokenAsync({ projectId, devicePushToken });
  await savePushDevice(data);
}

/** The person cannot do anything about a failure here, and the next opening of the app tries again. */
async function ignoreFailure(task: () => Promise<unknown>): Promise<void> {
  try {
    await task();
  } catch {
    // Not even in the log: the error may have the token.
  }
}
