import { Text, View } from "react-native";

interface PowerTagProps {
  label: string;
  value: string;
  detail: string | null;
}

/** Dark label of the power card: the peak of the day, or the time of the last reading. */
export function PowerTag({ label, value, detail }: PowerTagProps) {
  return (
    <View className="rounded-2xl bg-ink px-3 py-2">
      <Text className="font-normal text-[12px] text-surface">{label}</Text>
      <Text className="font-semibold text-[14px] text-accent-on-dark">{value}</Text>
      {detail && <Text className="font-normal text-[12px] text-surface">{detail}</Text>}
    </View>
  );
}
