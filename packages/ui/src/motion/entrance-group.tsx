import { createContext, useState, type PropsWithChildren } from "react";

interface EntranceContextValue {
  kind: "opening" | "page";
  from: "above" | "below";
  hasEntered(name: string): boolean;
  enter(name: string): void;
}

export const EntranceContext = createContext<EntranceContextValue | null>(null);

type EntranceGroupProps = PropsWithChildren<{
  /** The first data of a screen of the phone, or a page of the panel. */
  kind: EntranceContextValue["kind"];
  /** Where the page comes from. */
  from?: EntranceContextValue["from"];
}>;

/** Remembers what has already entered, for it not to enter again while the screen lives. */
export function EntranceGroup({ kind, from = "below", children }: EntranceGroupProps) {
  const [memory] = useState(createMemory);
  return <EntranceContext value={{ kind, from, ...memory }}>{children}</EntranceContext>;
}

function createMemory(): Pick<EntranceContextValue, "hasEntered" | "enter"> {
  const names = new Set<string>();
  return {
    hasEntered: (name) => names.has(name),
    enter: (name) => void names.add(name),
  };
}
