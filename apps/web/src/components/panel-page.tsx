import { useEffect, type PropsWithChildren, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";

import { useIsSlow, useRefreshAll, type PlantSituation } from "@zenite/core";
import { BOTTOM_NAV_HEIGHT, Collapsible, Heading, Notice, SlowHint, StatusLine } from "@zenite/ui";

import { useIsWide } from "@/navigation/use-is-wide";

type PanelPageProps = PropsWithChildren<{
  title: string;
  /** Null while it is not known. */
  subtitle: string | null;
  /** On the other side of the title. */
  actions?: ReactNode;
  /** There is still something without data on the screen. */
  isLoading?: boolean;
  /** For the screens with numbers of the plant, which say when they are not of now. */
  plant?: PlantSituation;
}>;

const MARGIN = 20;

export function PanelPage({ title, subtitle, actions, isLoading = false, plant, children }: PanelPageProps) {
  const { refresh, isRefreshing } = useRefreshAll();
  const isSlow = useIsSlow(isLoading);
  const isWide = useIsWide();
  const situation = plant?.situation;
  const notice = situation?.notice;

  useEffect(() => {
    document.title = `${title} · Zênite`;
  }, [title]);

  return (
    <ScrollView role="main" contentContainerStyle={{ gap: MARGIN, padding: MARGIN, paddingBottom: isWide ? MARGIN : BOTTOM_NAV_HEIGHT + 2 * MARGIN }}>
      <View className="flex-row flex-wrap items-center justify-between gap-3 px-1 pt-1">
        <View className="shrink gap-1">
          <Heading size="page">{title}</Heading>
          <Text className="min-h-[18px] font-normal text-[14px] text-ink-muted">{subtitle}</Text>
          {/* In a wide window, the side menu says it. */}
          {!isWide && situation && (
            <StatusLine title={situation.status.panelTitle} detail={situation.status.detail} tone={situation.status.tone} />
          )}
        </View>
        {actions}
      </View>
      <Collapsible isOpen={Boolean(notice)} gap={MARGIN}>
        {notice && <Notice text={notice} onRetry={refresh} isRetrying={isRefreshing} />}
      </Collapsible>
      {children}
      <SlowHint visible={isSlow} />
    </ScrollView>
  );
}
