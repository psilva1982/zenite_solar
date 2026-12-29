import { render, screen, userEvent } from "@testing-library/react-native";

import { BottomNav, type BottomNavItem } from "./bottom-nav";

test("marks where the person is, and goes to another place", async () => {
  const onPress = jest.fn();
  const items: BottomNavItem[] = [
    { key: "home", label: "Início", icon: "home", active: true, href: "/", onPress: jest.fn() },
    { key: "history", label: "Histórico", icon: "history", active: false, href: "/history", onPress },
  ];
  await render(<BottomNav items={items} />);

  expect(screen.getByRole("link", { name: "Início" })).toBeSelected();
  expect(screen.getByRole("link", { name: "Histórico" })).not.toBeSelected();
  await userEvent.press(screen.getByRole("link", { name: "Histórico" }));
  expect(onPress).toHaveBeenCalledTimes(1);
});
