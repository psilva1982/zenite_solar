import { render, screen } from "@testing-library/react-native";
import { Animated } from "react-native";

import { springs } from "@zenite/ui";

import { tabTransition } from "./tab-transition";

test("the tabs use the same spring as everything else", () => {
  expect(tabTransition({ width: 390, isStill: false }).transitionSpec).toEqual({ animation: "spring", config: springs.standard });
});

test.each([
  [-1, -390],
  [0, 0],
  [1, 390],
])("a screen leaves by one side and comes in by the other: progress %i", async (progress, translateX) => {
  const { sceneStyleInterpolator } = tabTransition({ width: 390, isStill: false });
  const { sceneStyle } = sceneStyleInterpolator!({ current: { progress: new Animated.Value(progress) } });

  await render(<Animated.View testID="scene" style={sceneStyle} />);

  expect(screen.getByTestId("scene")).toHaveStyle({ transform: [{ translateX }] });
});

test("with reduced motion the tabs change at once", () => {
  expect(tabTransition({ width: 390, isStill: true })).toEqual({ animation: "none" });
});
