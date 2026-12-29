import { SegmentedControl } from "./segmented-control";

const options = [
  { value: 5, label: "5 min" },
  { value: 10, label: "10 min" },
  { value: 15, label: "15 min" },
] as const;

export type IntervalMinutes = (typeof options)[number]["value"];

interface IntervalPickerProps {
  value: IntervalMinutes;
  onChange: (value: IntervalMinutes) => void;
}

export function IntervalPicker({ value, onChange }: IntervalPickerProps) {
  return <SegmentedControl label="Intervalo de atualização" options={options} value={value} onChange={onChange} />;
}
