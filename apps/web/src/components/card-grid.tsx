import { Children, type PropsWithChildren } from "react";
import { View } from "react-native";

import { Entrance } from "@zenite/ui";

const CELL = "min-w-0 flex-1 basis-[220px]";

type CardGridProps = PropsWithChildren<{
  /** For the cards to enter with the screen, and the place of the first one in the sequence. What only waits does not enter. */
  entrance?: { name: string; firstOrder: number };
}>;

/** As many cards per line as fit. */
export function CardGrid({ entrance, children }: CardGridProps) {
  return (
    <View className="flex-row flex-wrap gap-4">
      {Children.map(children, (child, index) =>
        entrance ? (
          <Entrance name={`${entrance.name} ${index}`} order={entrance.firstOrder + index} className={CELL}>
            {child}
          </Entrance>
        ) : (
          <View className={CELL}>{child}</View>
        ),
      )}
    </View>
  );
}
