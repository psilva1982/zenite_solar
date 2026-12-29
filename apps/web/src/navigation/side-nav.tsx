import { Text, View } from "react-native";

import { FOCUS_RING, Icon, Logo, type BottomNavItem } from "@zenite/ui";

import { PanelLink } from "@/components/panel-link";

import { SideNavStatus } from "./side-nav-status";

interface SideNavProps {
  items: BottomNavItem[];
}

export function SideNav({ items }: SideNavProps) {
  return (
    <View className="py-5 pl-5">
      <View role="navigation" aria-label="Principal" className="w-[200px] flex-1 gap-1.5 rounded-3xl bg-surface px-3.5 py-5">
        <View className="px-2 pb-[18px] pt-1">
          <Logo />
        </View>
        {items.map(({ key, label, icon, href, active, onPress }) => (
          <PanelLink
            key={key}
            href={href}
            isCurrent={active}
            onPress={onPress}
            className={`min-h-[44px] flex-row items-center gap-3 rounded-[22px] px-3.5 ${active ? "bg-ink" : "hover:bg-canvas"} ${FOCUS_RING}`}
          >
            <Icon name={icon} color={active ? "surface" : "ink"} />
            <Text className={`text-[15px] ${active ? "font-medium text-surface" : "font-normal text-ink"}`}>{label}</Text>
          </PanelLink>
        ))}
        <View className="flex-1" />
        <SideNavStatus />
      </View>
    </View>
  );
}
