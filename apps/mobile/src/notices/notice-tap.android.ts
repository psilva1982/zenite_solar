import {
  addNotificationResponseReceivedListener,
  clearLastNotificationResponse,
  getLastNotificationResponse,
} from "expo-notifications";

/** Gives the data of each tap once, with the one that opened the app. Returns how to stop. */
export function watchNoticeTaps(onTap: (data: unknown) => void): () => void {
  // The package keeps each tap before it tells the listener, which may hear of one already handled. So what counts is
  // the kept one, which is gone after it is handled.
  const handle = () => {
    const tap = getLastNotificationResponse();
    if (!tap) return;
    clearLastNotificationResponse();
    onTap(tap.notification.request.content.data);
  };

  const subscription = addNotificationResponseReceivedListener(handle);
  handle();
  return () => subscription.remove();
}
