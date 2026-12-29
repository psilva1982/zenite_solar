import { Text, View } from "react-native";

import { Button, ButtonText } from "../gluestack/button";

interface NoticeProps {
  text: string;
  onRetry: () => void;
  isRetrying: boolean;
}

/** Why the numbers on the screen are not of now. */
export function Notice({ text, onRetry, isRetrying }: NoticeProps) {
  return (
    <View className="flex-row items-center gap-3 rounded-[20px] bg-ink py-3.5 pl-4 pr-3.5">
      <Text role="alert" aria-live="polite" className="flex-1 font-normal text-[13px] leading-[18px] text-surface">
        {text}
      </Text>
      <Button variant="accent" onPress={onRetry} isDisabled={isRetrying}>
        <ButtonText>Tentar de novo</ButtonText>
      </Button>
    </View>
  );
}
