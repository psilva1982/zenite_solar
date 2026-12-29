import type { GestureResponderEvent } from "react-native";

const NEW_TAB_KEYS = ["ctrlKey", "metaKey", "shiftKey"] as const;

/**
 * Handles the press of a link. On the web it navigates without loading the page again, and leaves a click with Ctrl,
 * Shift or Command to the browser, which opens another tab or window.
 */
export function followLink(event: GestureResponderEvent, navigate: () => void): void {
  if (NEW_TAB_KEYS.some((key) => Reflect.get(event.nativeEvent, key) === true)) return;

  event.preventDefault();
  navigate();
}
