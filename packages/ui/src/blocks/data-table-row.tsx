import { Pressable, Text, View } from "react-native";

import { HOVER_FADE } from "../motion/hover-fade";
import { FOCUS_RING } from "../theme/focus-ring";

interface DataTableRowProps {
  label: string;
  cells: string[];
  strongCell?: number;
  isLast: boolean;
  /** Null when there is nothing to open. */
  onPress: (() => void) | null;
}

export const NAME_COLUMN = "flex-[1.4]";

/** A click works anywhere in the row. For the keyboard and the screen reader, the button is the name of the row. */
export function DataTableRow({ label, cells, strongCell, isLast, onPress }: DataTableRowProps) {
  const row = `min-h-[44px] flex-row items-center gap-3 ${isLast ? "" : "border-b border-line"}`;
  const name = <Text className="font-medium text-[14px] text-ink">{label}</Text>;
  const contents = (
    <>
      <View role="rowheader" className={NAME_COLUMN}>
        {onPress ? (
          <Pressable role="button" onPress={onPress} className={`min-h-[44px] justify-center rounded-md py-2 ${FOCUS_RING}`}>
            {name}
          </Pressable>
        ) : (
          <View className="py-2">{name}</View>
        )}
      </View>
      {cells.map((cell, index) => (
        <View key={index} role="cell" className="flex-1 py-2">
          <Text className={`text-right text-[14px] text-ink ${index === strongCell ? "font-semibold" : "font-normal"}`}>{cell}</Text>
        </View>
      ))}
    </>
  );

  if (!onPress) {
    return (
      <View role="row" className={row}>
        {contents}
      </View>
    );
  }
  return (
    <Pressable role="row" accessible={false} tabIndex={-1} onPress={onPress} className={`${row} web:hover:bg-canvas ${HOVER_FADE}`}>
      {contents}
    </Pressable>
  );
}
