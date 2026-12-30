import { View } from "react-native";

import { FOCUS_RING, HOVER_FADE, Icon, Logo, MarkedSwap, MarkedText, Marker, useMarker, type BottomNavItem } from "@zenite/ui";

import { PanelLink } from "@/components/panel-link";

import { SideNavStatus } from "./side-nav-status";

interface SideNavProps {
  items: BottomNavItem[];
}

export function SideNav({ items }: SideNavProps) {
  const { marker, track } = useMarker(items.find((item) => item.active)?.key ?? null);

  return (
    <View className="py-5 pl-5">
      <View role="navigation" aria-label="Principal" className="w-[200px] flex-1 gap-1.5 rounded-3xl bg-surface px-3.5 py-5">
        <View className="px-2 pb-[18px] pt-1">
          <Logo />
        </View>
        <Marker marker={marker} className="rounded-[22px] bg-ink" />
        {items.map(({ key, label, icon, href, active, onPress }) => (
          <PanelLink
            key={key}
            href={href}
            isCurrent={active}
            onPress={onPress}
            onLayout={track(key)}
            className={`min-h-[44px] rounded-[22px] ${FOCUS_RING}`}
            faceClassName={`flex-1 flex-row items-center gap-3 rounded-[22px] px-3.5 ${HOVER_FADE} ${active ? "" : "hover:bg-canvas"} ${active && !marker.isReady ? "bg-ink" : ""}`}
          >
            <MarkedSwap marker={marker} option={key} off={<Icon name={icon} />} on={<Icon name={icon} color="surface" />} />
            <MarkedText marker={marker} option={key} from="ink" to="surface" className={`text-[15px] ${active ? "font-medium" : "font-normal"}`}>
              {label}
            </MarkedText>
          </PanelLink>
        ))}
        <View className="flex-1" />
        <SideNavStatus />
      </View>
    </View>
  );
}
