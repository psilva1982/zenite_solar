import { Text, View } from "react-native";

import { StateDot } from "./state-dot";
import type { StateTone } from "./types";

interface StatusLineProps {
  title: string;
  detail: string | null;
  tone: StateTone;
  isLive?: boolean;
}

export function StatusLine({ title, detail, tone, isLive }: StatusLineProps) {
  return (
    <View className="flex-row items-center gap-2">
      <StateDot tone={tone} isLive={isLive} />
      <Text className="shrink font-normal text-[13px] text-ink-muted">{detail ? `${title} · ${detail}` : title}</Text>
    </View>
  );
}
