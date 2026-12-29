import { Text, View } from "react-native";

import { Extent } from "../motion/extent";
import { HOVER_FADE } from "../motion/hover-fade";
import { Touch } from "../motion/touch";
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
  /** When it starts to grow, in milliseconds, if it was not there before. */
  growsAfter: number;
  /** Another period is on its way. The bar goes down until it is gone, and does not answer. */
  isWaiting: boolean;
  /** Null when it does not answer. */
  onPress: (() => void) | null;
}

/** A thin line shows a zero, which is not the same as no data. */
const MIN_HEIGHT = 2;

/** The whole column answers to the press, however short the bar is. */
export function BarColumn({ ratio, radius, tone, tag, description, growsAfter, isWaiting, onPress }: BarColumnProps) {
  const press = isWaiting ? null : onPress;

  return (
    <Touch
      role="button"
      aria-label={description}
      origin="bottom"
      disabled={press === null}
      onPress={press ?? undefined}
      className={`h-full flex-1 ${FOCUS_RING}`}
      faceClassName={`flex-1 items-center ${HOVER_FADE} ${press ? "web:hover:opacity-80" : ""}`}
    >
      <View className="w-full max-w-[44px] flex-1 justify-end">
        <Extent
          testID="bar"
          axis="height"
          ratio={isWaiting ? 0 : ratio}
          growsAfter={growsAfter}
          className={barBackgrounds[tone]}
          style={{ minHeight: isWaiting ? 0 : MIN_HEIGHT, borderTopLeftRadius: radius, borderTopRightRadius: radius }}
        >
          {tag !== "" && !isWaiting && (
            <View className="absolute -top-5 w-20 items-center self-center">
              <Text numberOfLines={1} maxFontSizeMultiplier={1.2} className="font-semibold text-[12px] text-ink">
                {tag}
              </Text>
            </View>
          )}
        </Extent>
      </View>
    </Touch>
  );
}
