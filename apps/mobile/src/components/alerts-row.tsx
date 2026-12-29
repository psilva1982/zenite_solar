import { Pressable, Text, View } from "react-native";

import { FOCUS_RING, Icon } from "@zenite/ui";

interface AlertsRowProps {
  summary: string;
  onPress: () => void;
}

export function AlertsRow({ summary, onPress }: AlertsRowProps) {
  return (
    <Pressable
      role="button"
      aria-label={`Alertas: ${summary}`}
      onPress={onPress}
      className={`min-h-[56px] flex-row items-center justify-between gap-3 rounded-[20px] bg-surface px-4 active:opacity-80 ${FOCUS_RING}`}
    >
      <Text className="font-semibold text-[14px] text-ink">Alertas</Text>
      <View className="shrink flex-row items-center gap-2">
        <Text className="shrink text-right font-normal text-[14px] text-ink-muted">{summary}</Text>
        <Icon name="next" size={16} />
      </View>
    </Pressable>
  );
}
