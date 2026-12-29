import { View } from "react-native";

import type { StateTone } from "./types";

const backgrounds: Record<StateTone, string> = {
  ok: "bg-ok",
  warning: "bg-accent",
  danger: "bg-danger",
  idle: "bg-ink-disabled",
};

interface StateDotProps {
  tone: StateTone;
}

/** Goes with a text that says the same, because a color alone does not tell the state. */
export function StateDot({ tone }: StateDotProps) {
  return <View aria-hidden className={`h-2 w-2 rounded-full ${backgrounds[tone]}`} />;
}
