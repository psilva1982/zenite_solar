import type { PropsWithChildren, ReactNode } from "react";
import { Text, View } from "react-native";

import { Card, Entrance, Heading } from "@zenite/ui";

type PanelSectionProps = PropsWithChildren<{
  /** Null while it is not known, and its line stays empty. */
  title: string | null;
  isTitleHidden?: boolean;
  subtitle?: string;
  /** On the other side of the title. */
  aside?: ReactNode;
  /** Width below which it goes to its own line, and how much of the rest it takes. */
  basis: number;
  grow?: number;
  /** Place in the sequence of the page, where each section has its own. */
  order: number;
}>;

export function PanelSection({ title, isTitleHidden = false, subtitle, aside, basis, grow = 1, order, children }: PanelSectionProps) {
  return (
    <Entrance name={`section ${order}`} order={order} style={{ flexBasis: basis, flexGrow: grow, flexShrink: 1, minWidth: 0 }}>
      <Card size="panel" label={title ?? ""} className="grow">
        {!isTitleHidden && (
          <View className="flex-row flex-wrap items-start justify-between gap-3">
            <View className="shrink gap-1">
              {title === null ? (
                <View aria-hidden>
                  <Heading size="panel">{"\u00A0"}</Heading>
                </View>
              ) : (
                <Heading size="panel">{title}</Heading>
              )}
              {subtitle !== undefined && <Text className="min-h-[17px] font-normal text-[13px] text-ink-muted">{subtitle}</Text>}
            </View>
            {aside}
          </View>
        )}
        {children}
      </Card>
    </Entrance>
  );
}
