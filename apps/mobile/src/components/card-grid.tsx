import { Children, type PropsWithChildren } from "react";
import { View } from "react-native";

/** Two cards per line. */
export function CardGrid({ children }: PropsWithChildren) {
  return (
    <View className="flex-row flex-wrap gap-3">
      {Children.map(children, (child) => (
        <View className="min-w-[45%] flex-1 basis-[45%]">{child}</View>
      ))}
    </View>
  );
}
