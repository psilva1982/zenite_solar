import { Text, View } from "react-native";

interface EmptyChartProps {
  height?: number;
  /** Nobody knows yet if there is data. */
  isWaiting?: boolean;
}

export function EmptyChart({ height = 140, isWaiting = false }: EmptyChartProps) {
  return (
    <View testID="empty-chart" className="items-center justify-center rounded-2xl bg-canvas" style={{ height }}>
      {!isWaiting && <Text className="font-normal text-[14px] text-ink-muted">Sem dados neste período</Text>}
    </View>
  );
}
