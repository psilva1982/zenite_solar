import { createStandardRouterNavigator, StackRouter, type NavigatorContentProps } from "expo-router";
import { cloneElement, isValidElement, useState } from "react";

import { PageVisitContext, type PageVisit } from "./page-visit";

interface PanelSlotProps {
  /** Names of the routes, from the top of the menu to the bottom. */
  order: string[];
}

type PanelSlotContentProps = NavigatorContentProps<object, Record<string, never>, PanelSlotProps>;

/** The current page, as in the Slot of Expo Router. There, each visit is mounted from zero, even to the same page. */
function PanelSlotContent({ state, descriptors, order }: PanelSlotContentProps) {
  const route = state.routes[state.index];
  const visit = usePageVisits(route, order);
  const page = route && descriptors[route.key]?.render();
  if (!route || !isValidElement(page)) return null;

  return (
    <PageVisitContext value={visit}>
      {/* The name, and not the visit: another period of the history is the same page. */}
      {cloneElement(page, { key: route.name })}
    </PageVisitContext>
  );
}

export const PanelSlot = createStandardRouterNavigator(PanelSlotContent, StackRouter);

interface Route {
  key: string;
  name: string;
}

/** Compares each page with the one before, for the new one to come from its side of the menu. */
function usePageVisits(route: Route | undefined, order: string[]): PageVisit {
  const [visit, setVisit] = useState<PageVisit & { name: string }>({ key: route?.key ?? "", name: route?.name ?? "", from: "below" });
  if (!route || route.key === visit.key) return visit;

  const isAbove = order.indexOf(route.name) < order.indexOf(visit.name);
  const next = { key: route.key, name: route.name, from: isAbove ? "above" : "below" } as const;
  setVisit(next);
  return next;
}
