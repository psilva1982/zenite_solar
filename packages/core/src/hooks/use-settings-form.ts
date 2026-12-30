import { useState } from "react";

import type { Settings } from "@zenite/api-client";

import { errorText, type AppError } from "../errors/app-error";
import { buildSettingsView, parseTariff, type SettingsView } from "../services/settings-view";

import { useSettings } from "./use-settings";
import { useUpdateSettings } from "./use-update-settings";

const DEFAULT_INTERVAL = 5;
const INVALID_TARIFF = "Digite um valor como 0,95.";

type Interval = Settings["refreshIntervalMinutes"];

export interface SettingsForm {
  /** Null until they are read. */
  settings: SettingsView | null;
  /** Only without settings. */
  error: AppError | null;
  isLoading: boolean;
  tariff: {
    status: "idle" | "saving" | "saved" | "error";
    errorText: string | null;
    save(text: string): void;
  };
  interval: {
    value: Interval;
    errorText: string | null;
    save(value: Interval): void;
  };
}

/** Each field saves by itself and has its own result. */
export function useSettingsForm(): SettingsForm {
  const { data, error } = useSettings();
  const tariff = useUpdateSettings();
  const interval = useUpdateSettings();
  const [isTariffInvalid, setIsTariffInvalid] = useState(false);

  const savedInterval = data?.refreshIntervalMinutes ?? DEFAULT_INTERVAL;
  const chosenInterval = interval.isPending ? interval.variables.refreshIntervalMinutes : undefined;
  const tariffStatus = { idle: "idle", pending: "saving", success: "saved", error: "error" } as const;

  return {
    settings: data ? buildSettingsView(data) : null,
    error: data ? null : error,
    isLoading: !data && !error,
    tariff: {
      status: isTariffInvalid ? "error" : tariffStatus[tariff.status],
      errorText: isTariffInvalid ? INVALID_TARIFF : tariff.error && errorText(tariff.error),
      save(text) {
        const tariffPerKwh = parseTariff(text);
        setIsTariffInvalid(tariffPerKwh === null);
        if (tariffPerKwh !== null) tariff.mutate({ tariffPerKwh });
      },
    },
    interval: {
      value: chosenInterval ?? savedInterval,
      errorText: interval.error && errorText(interval.error),
      save: (refreshIntervalMinutes) => interval.mutate({ refreshIntervalMinutes }),
    },
  };
}
