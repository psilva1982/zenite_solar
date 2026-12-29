import { router, usePathname, type Href } from "expo-router";

import type { BottomNavItem, IconName } from "@zenite/ui";

const items = [
  { key: "overview", label: "Visão geral", icon: "overview", href: "/" },
  { key: "history", label: "Histórico", icon: "history", href: "/history" },
  { key: "inverter", label: "Inversor", icon: "inverter", href: "/inverter" },
  { key: "settings", label: "Ajustes", icon: "settings", href: "/settings" },
] as const satisfies { key: string; label: string; icon: IconName; href: Href }[];

/** The same items on the side and at the bottom. */
export function useMainNavItems(): BottomNavItem[] {
  const pathname = usePathname();
  return items.map((item) => ({ ...item, active: item.href === pathname, onPress: () => router.push(item.href) }));
}
