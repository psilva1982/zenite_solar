import { useGetInverter, type Inverter } from "@zenite/api-client";

import type { AppError } from "../errors/app-error";
import { fetchInverter } from "../repositories/plant-repository";

import { useLiveQuery } from "./use-live-query";

export function useInverter() {
  const live = useLiveQuery();
  return useGetInverter<Inverter, AppError>({ query: { queryFn: ({ signal }) => fetchInverter(signal), ...live } });
}
