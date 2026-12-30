import { Text, View } from "react-native";

import type { CardTone, Row } from "./types";

interface DetailListProps {
  rows: Row[];
  tone?: CardTone;
}

/** Names and values, one per line. A value that does not fit goes to the line below. */
export function DetailList({ rows, tone = "light" }: DetailListProps) {
  const isDark = tone === "dark";

  return (
    <View>
      {rows.map(({ label, value, accent }, index) => {
        const separator = index === 0 ? "" : `border-t ${isDark ? "border-line-on-dark" : "border-line"}`;
        const color = accent ? "text-accent-on-dark" : isDark ? "text-surface" : "text-ink";
        return (
          <View key={`${index} ${label}`} className={`min-h-[44px] flex-row flex-wrap content-center items-center justify-between gap-x-3 py-2 ${separator}`}>
            <Text className={`shrink font-normal text-[14px] ${isDark ? "text-muted-on-dark" : "text-ink-muted"}`}>{label}</Text>
            <Text className={`ml-auto shrink text-right font-semibold text-[14px] ${color}`}>{value}</Text>
          </View>
        );
      })}
    </View>
  );
}
