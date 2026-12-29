import { useWindowDimensions } from "react-native";

const WIDE = 1024;

/** Room for the side menu. */
export function useIsWide(): boolean {
  return useWindowDimensions().width >= WIDE;
}
