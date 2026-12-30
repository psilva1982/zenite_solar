import { render, screen } from "@testing-library/react-native";
import { registerCSS } from "react-native-css-interop/test";
import { useAnimatedStyle } from "react-native-reanimated";

import { styleOf } from "../testing/motion";

import { AnimatedView } from "./animated";

function Box() {
  const style = useAnimatedStyle(() => ({ transform: [{ scale: 1 }] }));
  return <AnimatedView testID="box" className="box" style={style} />;
}

test("a class and an animated style live together", async () => {
  registerCSS(".box { padding: 8px }");
  await render(<Box />);

  expect(styleOf(screen.getByTestId("box"))).toMatchObject({ padding: 8, transform: [{ scale: 1 }] });
});
