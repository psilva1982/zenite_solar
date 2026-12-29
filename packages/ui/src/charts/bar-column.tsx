import { Pressable, Text, View } from "react-native";

import { FOCUS_RING } from "../theme/focus-ring";

export type BarTone = "best" | "current" | "normal";

export const barBackgrounds: Record<BarTone, string> = { best: "bg-ink", current: "bg-accent", normal: "bg-bar" };

interface BarColumnProps {
  /** Height, from 0 to 1. */
  ratio: number;
  radius: number;
  tone: BarTone;
  tag: string;
  /** Read by a screen reader. */
  description: string;
  onPress: () => void;
}

/** A thin line shows a zero, which is not the same as no data. */
const MIN_HEIGHT = 2;

/** The whole column answers to the press, however short the bar is. */
export function BarColumn({ ratio, radius, tone, tag, description, onPress }: BarColumnProps) {
  return (
    <Pressable
      role="button"
      aria-label={description}
      onPress={onPress}
      className={`h-full flex-1 items-center active:opacity-70 web:hover:opacity-80 ${FOCUS_RING}`}
    >
      <View className="w-full max-w-[44px] flex-1 justify-end">
        <View
          testID="bar"
          className={barBackgrounds[tone]}
          style={{ height: `${ratio * 100}%`, minHeight: MIN_HEIGHT, borderTopLeftRadius: radius, borderTopRightRadius: radius }}
        >
          {tag !== "" && (
            <View className="absolute -top-5 w-20 items-center self-center">
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="font-semibold text-[12px] text-ink">
                {tag}
              </Text>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );
}
