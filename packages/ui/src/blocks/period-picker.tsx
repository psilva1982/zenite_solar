import { SegmentedControl } from "./segmented-control";

const options = [
  { value: "day", label: "Dia" },
  { value: "month", label: "Mês" },
  { value: "year", label: "Ano" },
  { value: "total", label: "Total" },
] as const;

export type PeriodOption = (typeof options)[number]["value"];

interface PeriodPickerProps {
  value: PeriodOption;
  onChange: (value: PeriodOption) => void;
  tone?: "surface" | "canvas";
}

export function PeriodPicker({ value, onChange, tone = "surface" }: PeriodPickerProps) {
  return <SegmentedControl label="Período" options={options} value={value} onChange={onChange} tone={tone} />;
}
