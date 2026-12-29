import { Text, View } from "react-native";

import { IconButton } from "./icon-button";

interface PeriodNavigatorProps {
  title: string;
  range: string | null;
  previousLabel: string;
  nextLabel: string;
  canGoBack: boolean;
  canGoForward: boolean;
  onShift: (step: -1 | 1) => void;
}

export function PeriodNavigator(props: PeriodNavigatorProps) {
  const { title, range, previousLabel, nextLabel, canGoBack, canGoForward, onShift } = props;

  return (
    <View className="flex-row items-center justify-between gap-2">
      <IconButton icon="previous" label={previousLabel} tone="canvas" isDisabled={!canGoBack} onPress={() => onShift(-1)} />
      <View aria-live="polite" className="shrink items-center">
        <Text className="text-center font-semibold text-[14px] text-ink">{title}</Text>
        {range && <Text className="font-normal text-[12px] text-ink-muted">{range}</Text>}
      </View>
      <IconButton icon="next" label={nextLabel} tone="canvas" isDisabled={!canGoForward} onPress={() => onShift(1)} />
    </View>
  );
}
