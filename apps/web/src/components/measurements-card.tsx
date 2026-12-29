import { Text } from "react-native";

import type { AppError, InverterView } from "@zenite/core";
import { CardSkeleton, DataTable } from "@zenite/ui";

import { PanelSection } from "./panel-section";
import { RetryPanel } from "./retry-panel";

const TITLE = "Strings e saída";

interface MeasurementsCardProps {
  /** Null while the inverter was not read. */
  table: InverterView["table"] | null;
  error: AppError | null;
  /** Place in the sequence of the page. */
  order: number;
}

export function MeasurementsCard({ table, error, order }: MeasurementsCardProps) {
  return (
    <PanelSection title={TITLE} basis={380} grow={2} order={order}>
      {table ? (
        <>
          <DataTable label={TITLE} columns={table.columns} rows={table.rows} strongCell={2} />
          <Text className="font-normal text-[13px] text-ink-muted">{table.note}</Text>
        </>
      ) : error ? (
        <RetryPanel error={error} />
      ) : (
        <CardSkeleton lines={4} />
      )}
    </PanelSection>
  );
}
