import { Text, View } from "react-native";

interface FactListProps {
  rows: { label: string; value: string }[];
}

/** Names on one side and values on the other. */
export function FactList({ rows }: FactListProps) {
  return (
    <View className="gap-2.5">
      {rows.map(({ label, value }) => (
        <View key={label} className="flex-row gap-4">
          <Text className="font-normal text-[14px] text-ink-muted">{label}</Text>
          <Text className="min-w-0 flex-1 text-right font-normal text-[14px] text-ink">{value}</Text>
        </View>
      ))}
    </View>
  );
}
