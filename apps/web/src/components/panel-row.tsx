import type { PropsWithChildren } from "react";
import { View } from "react-native";

/** Sections side by side. The ones that do not fit go to the line below. */
export function PanelRow({ children }: PropsWithChildren) {
  return <View className="flex-row flex-wrap gap-5">{children}</View>;
}
