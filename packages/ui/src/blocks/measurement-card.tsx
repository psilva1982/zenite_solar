import { Text, View } from "react-native";

import { Extent } from "../motion/extent";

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
  const textSize = isPanel ? "text-[13px]" : "text-[12px]";
  const isSplit = isDark && !isPanel;
  const details = (isSplit ? [detail, aside] : [[detail, aside].filter(Boolean).join(" · ")]).filter(Boolean);

  return (
    <View
      className={`${isDark ? "bg-ink" : "bg-surface"} ${isPanel ? "grow gap-2.5 rounded-3xl p-5" : "gap-1.5 rounded-[20px] px-4 py-3.5"}`}
    >
      <Text className={`${isPanel ? "text-[14px]" : "text-[13px]"} ${muted}`}>{title}</Text>
      <View className={isSplit ? "flex-row flex-wrap items-end justify-between gap-x-3" : "gap-1.5"}>
        <QuantityText quantity={quantity} size={isPanel ? "panel" : isDark ? "output" : "stat"} tone={tone} />
        <View className={isSplit ? "items-end pb-1" : ""}>
          {details.map((text) => (
            <Text key={text} className={`${isSplit ? "text-[13px]" : textSize} ${muted}`}>
              {text}
            </Text>
          ))}
        </View>
      </View>
      {note && <Text className={`${textSize} ${muted}`}>{note}</Text>}
      {share !== null && (
        <View aria-hidden className="h-1.5 overflow-hidden rounded-full bg-canvas">
          <Extent testID="share" axis="width" ratio={Math.round(share * 100) / 100} className="h-1.5 rounded-full bg-accent" />
        </View>
      )}
    </View>
  );
}
