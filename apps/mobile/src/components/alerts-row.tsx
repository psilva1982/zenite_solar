import { Pressable, Text, View } from "react-native";

import { FOCUS_RING, Icon } from "@zenite/ui";

interface AlertsRowProps {
  summary: string;
  /** How old the summary is, when it is not of now. */
  detail: string | null;
  onPress: () => void;
}

export function AlertsRow({ summary, detail, onPress }: AlertsRowProps) {
  return (
    <Pressable
      role="button"
      aria-label={`Alertas: ${[summary, detail].filter(Boolean).join(". ")}`}
      onPress={onPress}
      className={`min-h-[56px] flex-row items-center justify-between gap-3 rounded-[20px] bg-surface px-4 active:opacity-80 ${FOCUS_RING}`}
    >
      <Text className="font-semibold text-[14px] text-ink">Alertas</Text>
      <View className="shrink flex-row items-center gap-2">
        <View className="shrink items-end">
          <Text className="text-right font-normal text-[14px] text-ink-muted">{summary}</Text>
          {detail && <Text className="text-right font-normal text-[12px] text-ink-muted">{detail}</Text>}
        </View>
        <Icon name="next" size={16} />
      </View>
    </Pressable>
  );
}
