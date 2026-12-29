import { createEvent, fireEvent, render, screen } from "@testing-library/react";

import { BottomNav, type BottomNavItem } from "./bottom-nav";

const setup = () => {
  const onPress = jest.fn();
  const items: BottomNavItem[] = [
    { key: "home", label: "Visão geral", icon: "home", active: true, href: "/", onPress: jest.fn() },
    { key: "history", label: "Histórico", icon: "history", active: false, href: "/history", onPress },
  ];
  render(<BottomNav items={items} />);
  return { onPress, history: screen.getByRole("link", { name: "Histórico" }) };
};

test("the items are links, and the current one says so", () => {
  const { history } = setup();

  expect(screen.getByRole("navigation", { name: "Principal" })).toBeTruthy();
  expect(history.getAttribute("href")).toBe("/history");
  expect(history.getAttribute("aria-current")).toBeNull();
  expect(screen.getByRole("link", { name: "Visão geral" }).getAttribute("aria-current")).toBe("page");
});

test("a click navigates inside the app, without loading the page again", () => {
  const { history, onPress } = setup();
  const click = createEvent.click(history);

  fireEvent(history, click);

  expect(onPress).toHaveBeenCalledTimes(1);
  expect(click.defaultPrevented).toBe(true);
});

test("a click with Ctrl is left to the browser, which opens another tab", () => {
  const { history, onPress } = setup();
  const click = createEvent.click(history, { ctrlKey: true });

  fireEvent(history, click);

  expect(onPress).not.toHaveBeenCalled();
  expect(click.defaultPrevented).toBe(false);
});
