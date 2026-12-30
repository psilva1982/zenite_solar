import { useEffect, useLayoutEffect, useRef, type ComponentRef, type PropsWithChildren, type ReactNode } from "react";
import { ScrollView, Text, View } from "react-native";

import { useIsSlow, useRefreshAll, type PlantSituation } from "@zenite/core";
import { BOTTOM_NAV_HEIGHT, Collapsible, Entrance, EntranceGroup, Heading, Notice, SlowHint, StatusLine } from "@zenite/ui";

import { usePageVisit } from "@/navigation/page-visit";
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
  const page = useRef<ComponentRef<typeof ScrollView>>(null);
  const { key: visit, from } = usePageVisit();
  const lastVisit = useRef(visit);

  useEffect(() => {
    document.title = `${title} · Zênite`;
  }, [title]);

  // Another visit to the same page, as with another period of the history, does not mount it again.
  useLayoutEffect(() => {
    if (lastVisit.current === visit) return;
    lastVisit.current = visit;
    page.current?.scrollTo({ y: 0, animated: false });
  }, [visit]);

  return (
    <EntranceGroup kind="page" from={from}>
      <ScrollView
        ref={page}
        role="main"
        contentContainerStyle={{ gap: MARGIN, padding: MARGIN, paddingBottom: isWide ? MARGIN : BOTTOM_NAV_HEIGHT + 2 * MARGIN }}
      >
        <Entrance name="title" order={0} className="flex-row flex-wrap items-center justify-between gap-3 px-1 pt-1">
          <View className="shrink gap-1">
            <Heading size="page">{title}</Heading>
            <Text className="min-h-[18px] font-normal text-[14px] text-ink-muted">{subtitle}</Text>
            {/* In a wide window, the side menu says it. */}
            {!isWide && situation && (
              <StatusLine {...situation.status} title={situation.status.panelTitle} />
            )}
          </View>
          {actions}
        </Entrance>
        <Collapsible isOpen={Boolean(notice)} gap={MARGIN}>
          {notice && <Notice text={notice} onRetry={refresh} isRetrying={isRefreshing} />}
        </Collapsible>
        {children}
        <SlowHint visible={isSlow} />
      </ScrollView>
    </EntranceGroup>
  );
}
