import { useState } from "react";
import { Text, View } from "react-native";

import { Button, ButtonText } from "../gluestack/button";

import { DataTableRow, NAME_COLUMN } from "./data-table-row";

interface DataTableProps<T> {
  label: string;
  columns: string[];
  rows: { label: string; cells: string[]; target?: T | null }[];
  /** Column of the most important cells, counted after the name of the row. */
  strongCell?: number;
  /** How many rows show up before "Ver todos". */
  initialRows?: number;
  /** The rows are empty, and only keep their places. */
  isWaiting?: boolean;
  onSelect?: (target: T) => void;
}

export function DataTable<T>({ label, columns, rows, strongCell, initialRows = 5, isWaiting = false, onSelect }: DataTableProps<T>) {
  const [isExpanded, setIsExpanded] = useState(false);
  const visibleRows = isExpanded ? rows : rows.slice(0, initialRows);

  return (
    <View className="gap-3">
      <View role="table" aria-label={label}>
        <View role="row" className="min-h-[40px] flex-row items-center gap-3 py-2 border-b border-line">
          {columns.map((column, index) => (
            <View key={`${index} ${column}`} role="columnheader" className={index === 0 ? NAME_COLUMN : "flex-1"}>
              <Text className={`font-medium text-[13px] text-ink-muted ${index === 0 ? "" : "text-right"}`}>{column}</Text>
            </View>
          ))}
        </View>
        {visibleRows.map(({ label: name, cells, target }, index) => (
          <DataTableRow
            key={`${name}-${index}`}
            label={name}
            cells={cells}
            strongCell={strongCell}
            isLast={index === visibleRows.length - 1}
            onPress={onSelect && target != null ? () => onSelect(target) : null}
          />
        ))}
      </View>
      {!isWaiting && visibleRows.length < rows.length && (
        <Button variant="canvas" align="start" onPress={() => setIsExpanded(true)}>
          <ButtonText>Ver todos</ButtonText>
        </Button>
      )}
    </View>
  );
}
