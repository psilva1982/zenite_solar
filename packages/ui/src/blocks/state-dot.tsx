import { View } from "react-native";

import { Loop } from "../motion/loop";

import type { StateTone } from "./types";

const backgrounds: Record<StateTone, string> = {
  ok: "bg-ok",
  warning: "bg-accent",
  danger: "bg-danger",
  idle: "bg-ink-disabled",
};

interface StateDotProps {
  tone: StateTone;
  /** The plant generates now, and the number is of now. */
  isLive?: boolean;
}

/** Goes with a text that says the same, because a color alone does not tell the state. */
export function StateDot({ tone, isLive = false }: StateDotProps) {
  return (
    <View aria-hidden className="h-2 w-2">
      {isLive && <Loop kind="pulse" className={`absolute inset-0 rounded-full ${backgrounds[tone]}`} />}
      <View className={`h-2 w-2 rounded-full ${backgrounds[tone]}`} />
    </View>
  );
}
