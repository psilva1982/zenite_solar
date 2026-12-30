import type { BottomTabNavigationOptions } from "expo-router/js-tabs";
import { Animated } from "react-native";

import { springs } from "@zenite/ui";

interface TabTransitionInput {
  /** Width of the window, which is the way of a screen. */
  width: number;
  isStill: boolean;
}

/** The screen before leaves whole by one side while the next one comes in by the other, in the order of the menu. */
export function tabTransition({ width, isStill }: TabTransitionInput): BottomTabNavigationOptions {
  if (isStill) return { animation: "none" };
  return {
    transitionSpec: { animation: "spring", config: springs.standard },
    sceneStyleInterpolator: ({ current }) => ({
      sceneStyle: { transform: [{ translateX: Animated.multiply(current.progress, width) }] },
    }),
  };
}
