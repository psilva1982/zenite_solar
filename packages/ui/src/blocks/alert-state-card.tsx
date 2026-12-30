import { Text, View } from "react-native";

import { StateDot } from "./state-dot";
import type { StateTone } from "./types";

interface AlertStateCardProps {
  title: string;
  detail: string | null;
  tone: StateTone;
  size?: "card" | "inset";
}

/** State of the equipment at the moment. "inset" is for the panel, inside a white card. */
export function AlertStateCard({ title, detail, tone, size = "card" }: AlertStateCardProps) {
  const isInset = size === "inset";

  return (
    <View
      role="region"
      aria-label="Situação atual"
      className={`gap-1 ${isInset ? "rounded-2xl bg-canvas p-3.5" : "rounded-3xl bg-ink p-4"}`}
    >
      <View className="flex-row items-center gap-2">
        <StateDot tone={tone} />
        <Text className={`shrink ${isInset ? "font-semibold text-[14px] text-ink" : "font-medium text-[18px] text-surface"}`}>{title}</Text>
      </View>
      {detail && (
        <Text className={`font-normal text-[13px] ${isInset ? "text-ink-muted" : "text-muted-on-dark"}`}>{detail}</Text>
      )}
    </View>
  );
}
