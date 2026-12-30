import { createContext, use } from "react";

export interface PageVisit {
  /** Changes on each visit, and not with the arrows of the history. */
  key: string;
  /** Side of the menu where the page before was. */
  from: "above" | "below";
}

export const PageVisitContext = createContext<PageVisit>({ key: "", from: "below" });

export function usePageVisit(): PageVisit {
  return use(PageVisitContext);
}
