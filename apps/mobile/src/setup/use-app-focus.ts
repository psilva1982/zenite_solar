import { focusManager } from "@tanstack/react-query";
import { useEffect } from "react";
import { AppState } from "react-native";

/** Tells the queries whether the app is on the screen. React Native has no window focus. */
export function useAppFocus(): void {
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (status) => focusManager.setFocused(status === "active"));
    return () => subscription.remove();
  }, []);
}
