import type { PropsWithChildren } from "react";
import type { CSSAnimationProperties } from "react-native-reanimated";

import { AnimatedView } from "./animated";
import { durations, fades, scales } from "./motion-values";
import { useIsStill } from "./use-is-still";

const animations = {
  /** A ring that leaves and fades. */
  pulse: {
    animationName: {
      from: { opacity: fades.pulse, transform: [{ scale: 1 }] },
      to: { opacity: 0, transform: [{ scale: scales.pulse }] },
    },
    animationDuration: durations.pulse,
    animationTimingFunction: "ease-out",
    animationIterationCount: "infinite",
  },
  /** Fades and comes back. */
  breathe: {
    animationName: { "0%": { opacity: 1 }, "50%": { opacity: fades.breathe }, "100%": { opacity: 1 } },
    animationDuration: durations.breathe,
    animationTimingFunction: "ease-in-out",
    animationIterationCount: "infinite",
  },
} satisfies Record<string, CSSAnimationProperties>;

type LoopProps = PropsWithChildren<{
  kind: keyof typeof animations;
  className?: string;
}>;

/** Moves without an end. With reduced motion, a ring is not drawn, and what breathes stays as it is. */
export function Loop({ kind, className, children }: LoopProps) {
  const isStill = useIsStill();
  if (isStill && kind === "pulse") return null;

  return (
    <AnimatedView testID={`loop-${kind}`} className={className} style={isStill ? undefined : animations[kind]}>
      {children}
    </AnimatedView>
  );
}
