import { focusManager } from "@tanstack/react-query";
import { useEffect, useState } from "react";

const TICK_MS = 30_000;

/** The current time, for texts such as "há 3 min". The timer stops with the app, so coming back to it also counts. */
export function useNow(): Date {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const update = () => setNow(new Date());
    const timer = setInterval(update, TICK_MS);
    const unsubscribe = focusManager.subscribe(update);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, []);

  return now;
}
