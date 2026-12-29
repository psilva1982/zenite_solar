import { Children, type PropsWithChildren } from "react";
import { View } from "react-native";

/** As many cards per line as fit. */
export function CardGrid({ children }: PropsWithChildren) {
  return (
    <View className="flex-row flex-wrap gap-4">
      {Children.map(children, (child) => (
        <View className="min-w-0 flex-1 basis-[220px]">{child}</View>
      ))}
    </View>
  );
}
