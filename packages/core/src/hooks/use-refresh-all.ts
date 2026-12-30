import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

/** Reads again everything on the screen. The rest is read again when it shows up. */
export function useRefreshAll(): { refresh: () => void; isRefreshing: boolean } {
  const queryClient = useQueryClient();
  const [isRefreshing, setIsRefreshing] = useState(false);

  const refresh = () => {
    setIsRefreshing(true);
    void queryClient.invalidateQueries().finally(() => setIsRefreshing(false));
  };

  return { refresh, isRefreshing };
}
