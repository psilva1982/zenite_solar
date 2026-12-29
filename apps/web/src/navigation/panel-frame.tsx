import { View } from "react-native";

import { BottomNav, GlowBackground } from "@zenite/ui";

import { ROUTE_ORDER, useMainNavItems } from "./main-nav-items";
import { PanelSlot } from "./panel-slot";
import { SideNav } from "./side-nav";
import { useIsWide } from "./use-is-wide";

/** Background and menu around every screen. The menu does not scroll. */
export function PanelFrame() {
  const items = useMainNavItems();
  const isWide = useIsWide();

  return (
    <View className="flex-1 flex-row">
      <GlowBackground size="panel" />
      {isWide && <SideNav items={items} />}
      <View className="min-w-0 flex-1">
        <PanelSlot order={ROUTE_ORDER} />
      </View>
      {!isWide && (
        <View className="absolute inset-x-4 bottom-3 mx-auto max-w-[480px]">
          <BottomNav items={items} />
        </View>
      )}
    </View>
  );
}
