import { act, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { Screen } from "./screen";

const metrics = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 40, right: 0, bottom: 24, left: 0 } };

test("keeps away from the edges of the device, and refreshes when pulled", async () => {
  const onRefresh = jest.fn();
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen bottomSpace={84} refreshing={false} onRefresh={onRefresh}>
        <Text>conteúdo</Text>
      </Screen>
    </SafeAreaProvider>,
  );

  const scroll = screen.getByTestId("screen");
  expect(scroll.props.contentContainerStyle).toMatchObject({ paddingTop: 12, paddingBottom: 124 });
  await act(async () => scroll.props.refreshControl.props.onRefresh());
  expect(onRefresh).toHaveBeenCalledTimes(1);
});

test("a screen has its background, unless it stays over one that does not move", async () => {
  const wrap = (hasBackground?: boolean) => (
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen hasBackground={hasBackground} />
    </SafeAreaProvider>
  );
  await render(wrap());
  expect(screen.getAllByTestId("glow", { includeHiddenElements: true })).toHaveLength(1);

  await screen.rerender(wrap(false));
  expect(screen.queryByTestId("glow", { includeHiddenElements: true })).toBeNull();
});

test.each([true, false])("only the tabs have no scroll bar, which Android would light in each one that comes in (%p)", async (hasBackground) => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen hasBackground={hasBackground} />
    </SafeAreaProvider>,
  );
  expect(screen.getByTestId("screen")).toHaveProp("showsVerticalScrollIndicator", hasBackground);
});

test("what scrolls does not go under the clock, except for a picture that wants to", async () => {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen />
    </SafeAreaProvider>,
  );
  expect(screen.getByTestId("screen")).toHaveStyle({ marginTop: 40 });

  await screen.rerender(
    <SafeAreaProvider initialMetrics={metrics}>
      <Screen isFullBleed />
    </SafeAreaProvider>,
  );
  expect(screen.getByTestId("screen")).toHaveStyle({ marginTop: 0 });
  expect(screen.getByTestId("screen").props.contentContainerStyle).toMatchObject({ paddingTop: 52 });
});
