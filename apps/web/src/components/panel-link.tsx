import type { PropsWithChildren } from "react";
import type { LayoutChangeEvent } from "react-native";

import { followLink, Touch } from "@zenite/ui";

type PanelLinkProps = PropsWithChildren<{
  href: string;
  onPress: () => void;
  isCurrent?: boolean;
  className?: string;
  faceClassName?: string;
  onLayout?: (event: LayoutChangeEvent) => void;
}>;

/** A real link, which the browser can open in another tab. */
export function PanelLink({ href, onPress, isCurrent = false, children, ...props }: PanelLinkProps) {
  return (
    <Touch
      {...props}
      {...{ href }}
      role="link"
      aria-current={isCurrent ? "page" : undefined}
      onPress={(event) => followLink(event, onPress)}
    >
      {children}
    </Touch>
  );
}
