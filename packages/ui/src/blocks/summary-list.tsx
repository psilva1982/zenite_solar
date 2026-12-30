import { Text, View } from "react-native";

import { DetailList } from "./detail-list";
import type { Row } from "./types";

interface SummaryListProps {
  /** Name of the region. It is written only on the panel. */
  label: string;
  showTitle?: boolean;
  rows: Row[];
  /** The rows are empty, and only keep their places. */
  isWaiting?: boolean;
}

export function SummaryList({ label, showTitle = false, rows, isWaiting = false }: SummaryListProps) {
  return (
    <View role="region" aria-label={label} className={`rounded-3xl bg-ink ${showTitle ? "grow px-6 py-4" : "px-4 py-1.5"}`}>
      {showTitle && (
        <Text role="heading" aria-level={2} className="pb-1 pt-2 font-normal text-[22px] text-surface">
          {isWaiting ? "\u00A0" : label}
        </Text>
      )}
      <DetailList rows={rows} tone="dark" />
    </View>
  );
}
