import { errorText, useRefreshAll, type AppError } from "@zenite/core";
import { ErrorPanel } from "@zenite/ui";

interface RetryPanelProps {
  error: AppError;
}

/** Takes the place of what could not be read. */
export function RetryPanel({ error }: RetryPanelProps) {
  const { refresh, isRefreshing } = useRefreshAll();
  return <ErrorPanel text={errorText(error)} onRetry={refresh} isRetrying={isRefreshing} />;
}
