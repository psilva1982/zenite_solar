import { Text, View } from "react-native";

interface CenteredMessageProps {
  text: string;
}

/** Takes the whole screen, when there is nothing that the person can do. */
export function CenteredMessage({ text }: CenteredMessageProps) {
  return (
    <View className="flex-1 items-center justify-center bg-canvas px-8">
      <Text role="alert" className="text-center font-normal text-[15px] leading-[22px] text-ink">
        {text}
      </Text>
    </View>
  );
}
