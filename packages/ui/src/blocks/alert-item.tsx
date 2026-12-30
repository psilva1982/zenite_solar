import { Text, View } from "react-native";

interface AlertItemProps {
  name: string;
  summary: string;
  level?: string;
  /** "inset" is for an alert inside a white card. */
  tone?: "card" | "inset";
}

export function AlertItem({ name, summary, level, tone = "card" }: AlertItemProps) {
  return (
    <View className={`gap-1 px-4 py-3.5 ${tone === "card" ? "rounded-[20px] bg-surface" : "rounded-2xl bg-canvas"}`}>
      <View className="flex-row items-center justify-between gap-3">
        <Text className="shrink font-semibold text-[14px] text-ink">{name}</Text>
        {level && (
          <View className={`rounded-[10px] px-2.5 py-1 ${tone === "card" ? "bg-canvas" : "bg-surface"}`}>
            <Text className="font-normal text-[12px] text-ink">{level}</Text>
          </View>
        )}
      </View>
      <Text className="font-normal text-[13px] text-ink-muted">{summary}</Text>
    </View>
  );
}
