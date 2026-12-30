import { useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";

import { currentSelection, parseSelection, usePeriodNavigation, type PeriodNavigation } from "@zenite/core";

import { readText } from "./read-text";

/** The period lives in memory. The address changes it only when `notice`, which names a tap on a notice, is another one. */
export function useHistorySelection(today: string): PeriodNavigation {
  const params = useLocalSearchParams();
  const notice = readText(params.notice);
  const readSelection = () => parseSelection({ period: readText(params.period), date: readText(params.date) }, today);

  // From the first render on: reading the current month before the period of the notice would spend calls of Solarman.
  const [selection, setSelection] = useState(() => (notice ? readSelection() : currentSelection("month", today)));
  const navigation = usePeriodNavigation({ selection, onOpen: setSelection });
  const opened = useRef(notice);

  useEffect(() => {
    if (!notice || notice === opened.current) return;
    opened.current = notice;
    navigation.select(readSelection());
  });

  return navigation;
}
