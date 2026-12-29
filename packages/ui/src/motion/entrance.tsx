import { use, useEffect, useState, type PropsWithChildren } from "react";
import type { ViewProps } from "react-native";

import { Appear } from "./appear";
import { EntranceContext } from "./entrance-group";
import { delayOf, distances, scales, staggers } from "./motion-values";

type EntranceProps = PropsWithChildren<
  ViewProps & {
    /** Each name enters once while the group lives. */
    name: string;
    /** Place in the sequence, from the title, which is 0. */
    order: number;
    className?: string;
  }
>;

const kinds = {
  opening: { distance: distances.opening, scale: scales.opening, spring: "slow", stagger: staggers.opening },
  page: { distance: distances.page, scale: 1, spring: "standard", stagger: staggers.page },
} as const;

/** A title or a card that comes in with its screen. */
export function Entrance({ name, order, ...props }: EntranceProps) {
  const group = use(EntranceContext);
  const [isNew] = useState(() => group !== null && !group.hasEntered(name));
  const { distance, scale, spring, stagger } = kinds[group?.kind ?? "page"];

  useEffect(() => group?.enter(name), [group, name]);

  return (
    <Appear
      testID="entrance"
      {...props}
      from={{ y: group?.from === "above" ? -distance : distance, scale }}
      spring={spring}
      delay={delayOf(order, stagger)}
      isMoving={isNew}
    />
  );
}
