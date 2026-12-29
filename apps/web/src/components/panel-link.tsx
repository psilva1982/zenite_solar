import type { PropsWithChildren } from "react";
import { Pressable } from "react-native";

import { followLink } from "@zenite/ui";

type PanelLinkProps = PropsWithChildren<{
  href: string;
  onPress: () => void;
  isCurrent?: boolean;
  className?: string;
}>;

/** A real link, which the browser can open in another tab. */
export function PanelLink({ href, onPress, isCurrent = false, className, children }: PanelLinkProps) {
  return (
    <Pressable
      {...{ href }}
      role="link"
      aria-current={isCurrent ? "page" : undefined}
      onPress={(event) => followLink(event, onPress)}
      className={className}
    >
      {children}
    </Pressable>
  );
}
