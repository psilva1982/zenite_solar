import { act } from "@testing-library/react-native";
import { getAnimatedStyle } from "react-native-reanimated";

/** Longer than any movement. */
const LONGEST_MS = 3000;

/** Lets the time of the animations go by. The test needs the fake clock of Jest. */
export async function settle(ms = LONGEST_MS): Promise<void> {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
}

/** The types of Reanimated are the ones of the browser, where this function does nothing. */
type ReadStyle = (element: unknown) => Record<string, unknown>;

/** Style of an element at this moment of its animation. */
export const styleOf = getAnimatedStyle as unknown as ReadStyle;
