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

interface PeriodNavigationOptions {
  /** The app keeps it: the mobile one in memory, and the web one in the address of the page. */
  selection: PeriodSelection;
  onOpen(selection: PeriodSelection): void;
  /** For the arrows, when they are not the same as opening a period. */
  onMove?(selection: PeriodSelection): void;
}

export function usePeriodNavigation({ selection, onOpen, onMove = onOpen }: PeriodNavigationOptions): PeriodNavigation {
  /** Where the arrows started from. Null when they are not moving. */
  const [origin, setOrigin] = useState<PeriodSelection | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => () => clearTimeout(timer.current), []);

  return {
    selection,
    settled: origin ?? selection,
    select(next) {
      clearTimeout(timer.current);
      setOrigin(null);
      onOpen(next);
    },
    shift(step) {
      clearTimeout(timer.current);
      setOrigin(origin ?? selection);
      timer.current = setTimeout(() => setOrigin(null), SETTLE_MS);
      onMove(shiftSelection(selection, step));
    },
  };
}
