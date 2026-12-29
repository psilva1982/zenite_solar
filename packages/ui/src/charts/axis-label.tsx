import { Text, View } from "react-native";

interface AxisLabelProps {
  label: string;
  /** Center of the label, from 0 to 1. The ones at the ends stay inside the chart. */
  position: number;
}

const WIDTH = 48;

export function AxisLabel({ label, position }: AxisLabelProps) {
  const isFirst = position <= 0;
  const isLast = position >= 1;
  const place = isFirst ? { left: 0 } : isLast ? { right: 0 } : { left: `${position * 100}%` as const, marginLeft: -WIDTH / 2 };
  const align = isFirst ? "text-left" : isLast ? "text-right" : "text-center";

  return (
    <View className="absolute" style={{ width: WIDTH, ...place }}>
      <Text numberOfLines={1} maxFontSizeMultiplier={1.1} className={`font-normal text-[12px] text-ink-muted ${align}`}>
        {label}
      </Text>
    </View>
  );
}
