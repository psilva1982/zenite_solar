import { Text, View } from "react-native";

import { QuantityText } from "./quantity-text";
import type { CardSize, CardTone, Quantity } from "./types";

interface MeasurementCardProps {
  title: string;
  quantity: Quantity;
  detail: string;
  aside: string | null;
  note: string | null;
  /** Part of the total, from 0 to 1. Draws a bar. */
  share?: number | null;
  tone?: CardTone;
  size?: CardSize;
}

export function MeasurementCard(props: MeasurementCardProps) {
  const { title, quantity, detail, aside, note, share = null, tone = "light", size = "phone" } = props;
  const isPanel = size === "panel";
  const isDark = tone === "dark";
  const muted = `font-normal ${isDark ? "text-muted-on-dark" : "text-ink-muted"}`;
  const details = [detail, aside].filter(Boolean).join(" · ");

  return (
    <View
      className={`${isDark ? "bg-ink" : "bg-surface"} ${isPanel ? "gap-2.5 rounded-3xl p-5" : "gap-1.5 rounded-[20px] px-4 py-3.5"}`}
    >
      <Text className={`${isPanel ? "text-[14px]" : "text-[13px]"} ${muted}`}>{title}</Text>
      <QuantityText quantity={quantity} size={isPanel ? "panel" : isDark ? "output" : "stat"} tone={tone} />
      {details !== "" && <Text className={`${isPanel ? "text-[13px]" : "text-[12px]"} ${muted}`}>{details}</Text>}
      {note && <Text className={`${isPanel ? "text-[13px]" : "text-[12px]"} ${muted}`}>{note}</Text>}
      {share !== null && (
        <View aria-hidden className="h-1.5 overflow-hidden rounded-full bg-canvas">
          <View testID="share" className="h-1.5 rounded-full bg-accent" style={{ width: `${Math.round(share * 100)}%` }} />
        </View>
      )}
    </View>
  );
}
