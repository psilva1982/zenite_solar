import { usePathname, type Href } from "expo-router";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { BOTTOM_NAV_HEIGHT, BottomNav, type IconName } from "@zenite/ui";

const items = [
  { key: "home", label: "Início", icon: "home", href: "/" },
  { key: "history", label: "Histórico", icon: "history", href: "/history" },
  { key: "inverter", label: "Inversor", icon: "inverter", href: "/inverter" },
  { key: "settings", label: "Ajustes", icon: "settings", href: "/settings" },
] as const satisfies { key: string; label: string; icon: IconName; href: Href }[];

const MARGIN = 8;

/** What a screen leaves free at the bottom, besides the edge of the device. */
export const MAIN_NAV_SPACE = BOTTOM_NAV_HEIGHT + MARGIN;

interface MainNavProps {
  onNavigate: (href: Href) => void;
}

/** Floats over the screens. */
export function MainNav({ onNavigate }: MainNavProps) {
  const pathname = usePathname();
  const { bottom } = useSafeAreaInsets();

  return (
    <View className="absolute inset-x-4" style={{ bottom: bottom + MARGIN }}>
      <BottomNav items={items.map((item) => ({ ...item, active: item.href === pathname, onPress: () => onNavigate(item.href) }))} />
    </View>
  );
}
