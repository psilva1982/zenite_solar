import { Text, View } from "react-native";

import { QuantityText } from "./quantity-text";
import type { CardSize, CardTone, Note, Quantity } from "./types";

interface StatCardProps {
  title: string;
  /** Longer title, for the panel. */
  panelTitle?: string;
  quantity: Quantity;
  note: Note | null;
  tone?: CardTone;
  size?: CardSize;
}

export function StatCard({ title, panelTitle = title, quantity, note, tone = "light", size = "phone" }: StatCardProps) {
  const isPanel = size === "panel";
  const isDark = tone === "dark";
  const muted = isDark ? "text-muted-on-dark" : "text-ink-muted";
  const text = isPanel ? (note?.panelText ?? note?.text) : note?.text;

  return (
    <View
      className={`${isDark ? "bg-ink" : "bg-surface"} ${isPanel ? "grow gap-2.5 rounded-3xl p-5" : "gap-1.5 rounded-[20px] px-4 py-3.5"}`}
    >
      <Text className={`font-normal ${isPanel ? "text-[14px]" : "text-[13px]"} ${muted}`}>{isPanel ? panelTitle : title}</Text>
      <QuantityText quantity={quantity} size={isPanel ? "panel" : "stat"} tone={tone} />
      {note && (
        <Text className={`font-normal ${isPanel ? "text-[13px]" : "text-[12px]"} ${muted}`}>
          {note.lead ? `${note.lead} ` : null}
          {note.strong && <Text className={`font-semibold ${isDark ? "text-accent-on-dark" : "text-ink"}`}>{note.strong}</Text>}
          {note.strong && text ? ` ${text}` : text}
        </Text>
      )}
    </View>
  );
}
