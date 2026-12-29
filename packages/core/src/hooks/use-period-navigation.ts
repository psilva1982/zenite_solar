import { useEffect, useRef, useState } from "react";

import { shiftSelection, type PeriodSelection } from "../services/period-selection";

/** Each period never seen spends Solarman calls, so passing by dozens of them must not read each one. */
const SETTLE_MS = 500;

export interface PeriodNavigation {
  /** What the person sees chosen. */
  selection: PeriodSelection;
  /** What must be read, half a second after the last arrow. */
  settled: PeriodSelection;
  select(selection: PeriodSelection): void;
  shift(step: -1 | 1): void;
}

export function usePeriodNavigation(initial: PeriodSelection): PeriodNavigation {
  const [selection, setSelection] = useState(initial);
  const [settled, setSettled] = useState(initial);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    selection,
    settled,
    select(next) {
      clearTimeout(timer.current);
      setSelection(next);
      setSettled(next);
    },
    shift(step) {
      const next = shiftSelection(selection, step);
      clearTimeout(timer.current);
      setSelection(next);
      timer.current = setTimeout(() => setSettled(next), SETTLE_MS);
    },
  };
}
