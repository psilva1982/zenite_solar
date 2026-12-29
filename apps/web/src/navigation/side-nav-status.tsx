import { Text, View } from "react-native";

import { capitalize, usePlantSituation } from "@zenite/core";
import { StateDot } from "@zenite/ui";

/** How the plant is, on every screen. */
export function SideNavStatus() {
  const { situation } = usePlantSituation();
  if (!situation) return null;
  const { panelTitle, detail, tone, isLive } = situation.status;

  return (
    <View className="gap-1 rounded-[18px] bg-canvas p-3.5">
      <View className="flex-row items-center gap-2">
        <StateDot tone={tone} isLive={isLive} />
        <Text className="shrink font-semibold text-[14px] text-ink">{panelTitle}</Text>
      </View>
      {detail && <Text className="font-normal text-[13px] text-ink-muted">{capitalize(detail)}</Text>}
    </View>
  );
}
