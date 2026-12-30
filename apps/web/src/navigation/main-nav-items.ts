import { router, usePathname, type Href } from "expo-router";

import type { BottomNavItem, IconName } from "@zenite/ui";

const items = [
  { key: "overview", label: "Visão geral", icon: "overview", href: "/" },
  { key: "history", label: "Histórico", icon: "history", href: "/history" },
  { key: "inverter", label: "Inversor", icon: "inverter", href: "/inverter" },
  { key: "settings", label: "Ajustes", icon: "settings", href: "/settings" },
] as const satisfies { key: string; label: string; icon: IconName; href: Href }[];

/** Names of the routes, from the top of the menu to the bottom. */
export const ROUTE_ORDER = items.map(({ href }) => (href === "/" ? "index" : href.slice(1)));

/** The same items on the side and at the bottom. */
export function useMainNavItems(): BottomNavItem[] {
  const pathname = usePathname();
  return items.map((item) => ({ ...item, active: item.href === pathname, onPress: () => router.push(item.href) }));
}
