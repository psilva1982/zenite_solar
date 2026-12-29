import { Text, View } from "react-native";

interface SlowHintProps {
  visible: boolean;
}

export function SlowHint({ visible }: SlowHintProps) {
  return (
    <View aria-live="polite">
      {visible && (
        <Text className="text-center font-normal text-[13px] text-ink-muted">Está demorando mais que o normal.</Text>
      )}
    </View>
  );
}
