import { useState } from "react";
import { Text, View } from "react-native";

import { Button, ButtonText } from "../gluestack/button";

import { DataTableRow } from "./data-table-row";

interface DataTableProps<T> {
  label: string;
  columns: string[];
  rows: { label: string; cells: string[]; target?: T | null }[];
  /** How many rows show up before "Ver todos". */
  initialRows?: number;
  onSelect?: (target: T) => void;
}

export function DataTable<T>({ label, columns, rows, initialRows = 5, onSelect }: DataTableProps<T>) {
  const [isExpanded, setIsExpanded] = useState(false);
  const visibleRows = isExpanded ? rows : rows.slice(0, initialRows);

  return (
    <View className="gap-3">
      <View role="table" aria-label={label}>
        <View role="row" className="min-h-[40px] flex-row items-center gap-3 border-b border-line">
          {columns.map((column) => (
            <View key={column} role="columnheader" className="flex-1">
              <Text className="font-medium text-[13px] text-ink-muted">{column}</Text>
            </View>
          ))}
        </View>
        {visibleRows.map(({ label: name, cells, target }, index) => (
          <DataTableRow
            key={`${name}-${index}`}
            label={name}
            cells={cells}
            onPress={onSelect && target != null ? () => onSelect(target) : null}
          />
        ))}
      </View>
      {visibleRows.length < rows.length && (
        <Button variant="canvas" onPress={() => setIsExpanded(true)} className="self-start">
          <ButtonText>Ver todos</ButtonText>
        </Button>
      )}
    </View>
  );
}
