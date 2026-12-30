import { useReducedMotion } from "react-native-reanimated";

/** The person asked the device for less motion: nothing goes from one place to another, grows or pulses. */
export function useIsStill(): boolean {
  return useReducedMotion();
}
