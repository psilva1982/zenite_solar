import { useGetOverview, type Overview } from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { fetchOverview } from "../repositories/plant-repository";

import { useLiveQuery } from "./use-live-query";

export function useOverview() {
  const live = useLiveQuery();
  return useGetOverview<Overview, AppError>({ query: { queryFn: ({ signal }) => fetchOverview(signal), ...live } });
}
