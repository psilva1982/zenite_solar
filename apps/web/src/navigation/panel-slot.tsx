import { createStandardRouterNavigator, StackRouter, type NavigatorContentProps } from "expo-router";
import { cloneElement, isValidElement } from "react";

import { PageVisitContext } from "./page-visit";

/** The current page, as in the Slot of Expo Router. There, each visit is mounted from zero, even to the same page. */
function PanelSlotContent({ state, descriptors }: NavigatorContentProps<object>) {
  const route = state.routes[state.index];
  const page = route && descriptors[route.key]?.render();
  if (!route || !isValidElement(page)) return null;

  return (
    <PageVisitContext value={{ key: route.key, from: "below" }}>
      {/* The name, and not the visit: another period of the history is the same page. */}
      {cloneElement(page, { key: route.name })}
    </PageVisitContext>
  );
}

export const PanelSlot = createStandardRouterNavigator(PanelSlotContent, StackRouter);
