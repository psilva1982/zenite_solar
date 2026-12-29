import type { ComponentProps } from "react";
import { View } from "react-native";

import { PeriodPicker } from "@zenite/ui";

/** The picker takes the whole line of a phone. Here it stands beside a title. */
export function PeriodChoice(props: ComponentProps<typeof PeriodPicker>) {
  return (
    <View className="w-full max-w-[272px]">
      <PeriodPicker {...props} />
    </View>
  );
}
