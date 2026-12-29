import { useState } from "react";
import { Text, View } from "react-native";

import { delayOf, staggers } from "../motion/motion-values";

import { AxisLabel } from "./axis-label";
import { BarColumn, barBackgrounds, type BarTone } from "./bar-column";

export interface Bar<T> {
  id: string;
  /** Height, from 0 to 1. Null without data. */
  ratio: number | null;
  tone: BarTone;
  tag: string;
  description: string;
  /** What a press opens. Null when there is nothing to open. */
  target: T | null;
}

export interface BarChartProps<T> {
  bars: Bar<T>[];
  ticks: { index: number; label: string }[];
  legend: { tone: BarTone; label: string }[];
  description: string;
  height: number;
  gap: number;
  /** Of the top corners. */
  radius: number;
  /** Numbers over the bars, when there is room for them. */
  showTags?: boolean;
  /** The bars of another period are on their way. These go down to the line, and only keep the room. */
  isWaiting?: boolean;
  onSelect: (target: T) => void;
}

/** Room for the numbers over the bars. */
const TAG_HEIGHT = 24;

/** From here on, the bars are many, and grow closer in time to each other. */
const MANY_BARS = 13;

export function BarChart<T>(props: BarChartProps<T>) {
  const { bars, ticks, legend, description, height, gap, radius, showTags = false, isWaiting = false, onSelect } = props;
  /** Only the bars of the first drawing grow in a sequence. */
  const [firstBars] = useState(bars);
  const stagger = bars.length < MANY_BARS ? staggers.fewBars : staggers.manyBars;
  const labelStyle = isWaiting ? "opacity-0" : "";

  return (
    <View className="gap-2">
      <View
        role="group"
        aria-label={description}
        aria-hidden={isWaiting}
        className="flex-row border-b border-line"
        style={{ height, gap, paddingTop: showTags ? TAG_HEIGHT : 0 }}
      >
        {/* By position, and not by day, for a bar to go on from one period to another. */}
        {bars.map(({ ratio, tone, tag, description: name, target }, index) =>
          ratio === null ? (
            <View key={index} accessible role="img" aria-label={name} className="flex-1" />
          ) : (
            <BarColumn
              key={index}
              ratio={isWaiting ? 0 : ratio}
              tone={tone}
              radius={radius}
              tag={showTags && !isWaiting ? tag : ""}
              description={name}
              growsAfter={bars === firstBars ? delayOf(index, stagger) : 0}
              onPress={isWaiting || target === null ? null : () => onSelect(target)}
            />
          ),
        )}
      </View>
      {/* Half a gap wider on each side, so that every label has the same room and stays under its bar. */}
      <View aria-hidden className={`h-4 ${labelStyle}`} style={{ marginHorizontal: -gap / 2 }}>
        {ticks.map(({ index, label }) => (
          <AxisLabel key={label} label={label} position={(index + 0.5) / bars.length} />
        ))}
      </View>
      {legend.length > 0 && (
        <View aria-hidden={isWaiting} className={`flex-row flex-wrap gap-4 ${labelStyle}`}>
          {legend.map(({ tone, label }) => (
            <View key={tone} className="flex-row items-center gap-1.5">
              <View className={`h-2.5 w-2.5 rounded-[3px] ${barBackgrounds[tone]}`} />
              <Text className="font-normal text-[12px] text-ink-muted">{label}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
