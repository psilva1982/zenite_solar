import { formatDeviceDay } from "../formats/plant-time";
import { plantDay } from "../services/overview-view";

import { useNow } from "./use-now";
import { useOverview } from "./use-overview";

/** Current day of the plant. Until the first answer, it is the one of the device, which is almost always the same. */
export function usePlantToday(): string {
  const { data: overview } = useOverview();
  const now = useNow();
  return overview ? plantDay(overview, now) : formatDeviceDay(now);
}
