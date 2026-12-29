import { useState, type PropsWithChildren, type ReactNode } from "react";

import { Appear } from "./appear";
import { distances } from "./motion-values";

/** The last choice of a period, and the side where it is. */
export interface Turn {
  id: string;
  side: "left" | "right";
}

type SwapProps = PropsWithChildren<{
  /** What is shown. Another one comes in moving. */
  id: string;
  turn?: Turn;
  className?: string;
  /** In the place of the text while the next one is on its way, which still comes from its own side. */
  placeholder?: ReactNode;
}>;

type Place = { x?: number; y?: number };

interface Shown {
  id: string;
  turnId: string | undefined;
  /** Where the text starts. A choice made while waiting is kept until the text arrives. */
  from: Place;
  isMoving: boolean;
  isWaiting: boolean;
}

const FROM_BELOW: Place = { y: distances.swap };

function sideOf({ side }: Turn): Place {
  return { x: side === "left" ? -distances.swap : distances.swap };
}

/** Text that changes. The new one comes from the side of the period just chosen, or from below when it is a new reading. */
export function Swap({ id, turn, className, placeholder, children }: SwapProps) {
  const isWaiting = Boolean(placeholder);
  const [shown, setShown] = useState<Shown>({ id, turnId: turn?.id, from: FROM_BELOW, isMoving: false, isWaiting });

  if (shown.id !== id || shown.turnId !== turn?.id || shown.isWaiting !== isWaiting) {
    setShown({
      id,
      turnId: turn?.id,
      from: turn !== undefined && shown.turnId !== turn.id ? sideOf(turn) : shown.isWaiting ? shown.from : FROM_BELOW,
      isMoving: shown.isMoving || shown.isWaiting || shown.id !== id,
      isWaiting,
    });
  }
  if (isWaiting) return placeholder;

  return (
    <Appear key={shown.id} from={shown.from} isMoving={shown.isMoving} className={className}>
      {children}
    </Appear>
  );
}
