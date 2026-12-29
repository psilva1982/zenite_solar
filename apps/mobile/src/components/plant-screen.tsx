import type { PropsWithChildren, ReactNode } from "react";

import { useIsSlow, useRefreshAll, type PlantSituation } from "@zenite/core";
import { Collapsible, EntranceGroup, Notice, Screen, SCREEN_GAP, SlowHint } from "@zenite/ui";

import { MAIN_NAV_SPACE } from "@/navigation/main-nav";

type PlantScreenProps = PropsWithChildren<{
  plant: PlantSituation;
  header: ReactNode;
  /** There is still something without data on the screen. */
  isLoading: boolean;
}>;

/** A screen with data of the plant: pulls to read again, and says when the numbers are not of now. */
export function PlantScreen({ plant, header, isLoading, children }: PlantScreenProps) {
  const { refresh, isRefreshing } = useRefreshAll();
  const isSlow = useIsSlow(isLoading);
  const notice = plant.situation?.notice;

  return (
    <EntranceGroup kind="opening">
      <Screen bottomSpace={MAIN_NAV_SPACE} refreshing={isRefreshing} onRefresh={refresh}>
        {header}
        <Collapsible isOpen={Boolean(notice)} gap={SCREEN_GAP}>
          {notice && <Notice text={notice} onRetry={refresh} isRetrying={isRefreshing} />}
        </Collapsible>
        {children}
        <SlowHint visible={isSlow} />
      </Screen>
    </EntranceGroup>
  );
}
