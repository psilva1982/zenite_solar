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

const FROM_BELOW = { y: distances.swap };

/** Text that changes. The new one comes from the side of the period just chosen, or from below when it is a new reading. */
export function Swap({ id, turn, className, placeholder, children }: SwapProps) {
  const [shown, setShown] = useState({ id, turnId: turn?.id, from: FROM_BELOW as { x?: number; y?: number }, isMoving: false });

  if (placeholder) return placeholder;
  if (shown.id !== id || shown.turnId !== turn?.id) {
    const isTurn = turn !== undefined && shown.turnId !== turn.id;
    const isSame = shown.id === id;
    setShown({
      id,
      turnId: turn?.id,
      from: isTurn ? { x: turn.side === "left" ? -distances.swap : distances.swap } : FROM_BELOW,
      isMoving: isSame ? shown.isMoving : true,
    });
  }

  return (
    <Appear key={shown.id} from={shown.from} isMoving={shown.isMoving} className={className}>
      {children}
    </Appear>
  );
}
