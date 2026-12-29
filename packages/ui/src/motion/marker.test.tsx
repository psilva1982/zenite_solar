import { fireEvent, render, screen } from "@testing-library/react-native";

import { BottomNav, type BottomNavItem } from "../blocks/bottom-nav";
import { settle, styleOf } from "../testing/motion";

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

const nav = (current: string | null) => {
  const items = [
    ["home", "Início"],
    ["history", "Histórico"],
  ] as const;
  return (
    <BottomNav
      items={items.map(([key, label]): BottomNavItem => ({ key, label, icon: key, active: key === current, href: "/", onPress: jest.fn() }))}
    />
  );
};
const hidden = { includeHiddenElements: true };

async function measure() {
  for (const [index, name] of ["Início", "Histórico"].entries()) {
    const layout = { x: 8 + index * 90, y: 8, width: 90, height: 52 };
    await fireEvent(screen.getByRole("link", { name }), "layout", { nativeEvent: { layout } });
  }
  await settle();
}

test("where no item is the current one, there is no marker, and it comes back in place", async () => {
  await render(nav(null));
  await measure();
  expect(screen.queryByTestId("marker", hidden)).toBeNull();

  await screen.rerender(nav("history"));
  await settle(0);
  expect(styleOf(screen.getByTestId("marker", hidden))).toMatchObject({ transform: [{ translateX: 98 }, { translateY: 8 }] });
});

test("the marker is only a drawing", async () => {
  await render(nav("home"));
  await measure();

  expect(screen.queryByTestId("marker")).toBeNull();
  expect(screen.getByTestId("marker", hidden)).toBeOnTheScreen();
  expect(screen.getAllByRole("link")).toHaveLength(2);
});
