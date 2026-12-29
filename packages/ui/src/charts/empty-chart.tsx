import { Text, View } from "react-native";

interface EmptyChartProps {
  height?: number;
}

export function EmptyChart({ height = 140 }: EmptyChartProps) {
  return (
    <View className="items-center justify-center rounded-2xl bg-canvas" style={{ height }}>
      <Text className="font-normal text-[14px] text-ink-muted">Sem dados neste período</Text>
    </View>
  );
}
