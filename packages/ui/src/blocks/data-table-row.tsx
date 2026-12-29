import { Pressable, Text, View } from "react-native";

import { FOCUS_RING } from "../theme/focus-ring";

interface DataTableRowProps {
  label: string;
  cells: string[];
  /** Null when there is nothing to open. */
  onPress: (() => void) | null;
}

const ROW = "min-h-[44px] flex-row items-center gap-3 border-b border-line";

/** A click works anywhere in the row. For the keyboard and the screen reader, the button is the name of the row. */
export function DataTableRow({ label, cells, onPress }: DataTableRowProps) {
  const name = <Text className="font-medium text-[14px] text-ink">{label}</Text>;
  const contents = (
    <>
      <View role="rowheader" className="flex-1">
        {onPress ? (
          <Pressable role="button" onPress={onPress} className={`min-h-[44px] justify-center rounded-md ${FOCUS_RING}`}>
            {name}
          </Pressable>
        ) : (
          name
        )}
      </View>
      {cells.map((cell, index) => (
        <View key={index} role="cell" className="flex-1">
          <Text className={`text-[14px] text-ink ${index === 0 ? "font-semibold" : "font-normal"}`}>{cell}</Text>
        </View>
      ))}
    </>
  );

  if (!onPress) {
    return (
      <View role="row" className={ROW}>
        {contents}
      </View>
    );
  }
  return (
    <Pressable role="row" accessible={false} tabIndex={-1} onPress={onPress} className={`${ROW} web:hover:bg-canvas`}>
      {contents}
    </Pressable>
  );
}
