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
import { deleteItemAsync, getItemAsync, setItemAsync } from "expo-secure-store";

import { savePushDevice } from "@zenite/core";

/**
 * The API sends each notice to one of these. Without them the notices would still appear, in another channel: these exist so
 * that each kind has its own name and its own switch in the settings of the phone.
 */
const CHANNELS = { daily: "Produção do dia", monthly: "Resumo do mês", access: "Acesso ao Zênite" };

const ANSWERED_KEY = "zenite.notices-answered";

/** Saved from the moment the person leaves until Firebase erases the token. */
const TO_STOP_KEY = "zenite.notices-to-stop";

/** Whether the phone should get notices now. Firebase may finish erasing the token only after the next login. */
let isWanted = false;

/** Asks for permission, only once, and tells the API where to send the notices of this session. */
export function registerPhone(): Promise<void> {
  isWanted = true;
  return ignoreFailure(async () => {
    await ignoreFailure(() => deleteItemAsync(TO_STOP_KEY));
    // Before the question: Android 13 only shows it to an app with channels.
    for (const [id, name] of Object.entries(CHANNELS)) {
      await setNotificationChannelAsync(id, { name, importance: AndroidImportance.DEFAULT });
    }
    if (await getPermission()) await savePhone();
  });
}

/**
 * Stops the notices when the API does not answer. Firebase needs the network for that too: without it, the notices go on
 * until the app opens with network, and finishForgettingPhone tries again.
 */
export async function forgetPhone(): Promise<void> {
  isWanted = false;
  await ignoreFailure(() => setItemAsync(TO_STOP_KEY, "true"));
  await Promise.all([
    // Otherwise the package links the phone to Expo again at the next start, even without a session.
    ignoreFailure(() => setAutoServerRegistrationEnabledAsync(false)),
    ignoreFailure(eraseDeviceToken),
  ]);
}

/**
 * For an opening without a session. It does nothing if the session ended by itself, because that phone still has to get the
 * notice to sign in again.
 */
export function finishForgettingPhone(): Promise<void> {
  return ignoreFailure(async () => {
    if (await getItemAsync(TO_STOP_KEY)) await forgetPhone();
  });
}

/** Registers the phone again when Firebase changes its token. Returns how to stop. */
export function watchDeviceToken(): () => void {
  const subscription = addPushTokenListener((deviceToken) => {
    void ignoreFailure(() => savePhoneIfAllowed(deviceToken));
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

async function eraseDeviceToken(): Promise<void> {
  await unregisterForNotificationsAsync();
  // While Firebase erases a token, it still gives it to who asks. A login in the meantime registered the one now erased.
  await (isWanted ? savePhoneIfAllowed() : deleteItemAsync(TO_STOP_KEY));
}

/** For when nobody asked the person: Firebase may give a token before the answer about the permission. */
async function savePhoneIfAllowed(devicePushToken?: DevicePushToken): Promise<void> {
  if ((await getPermissionsAsync()).granted) await savePhone(devicePushToken);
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
