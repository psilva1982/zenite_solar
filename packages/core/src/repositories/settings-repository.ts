import { getSettings, updateSettings, type Settings, type UpdateSettings } from "@zenite/api-client";
import { GetSettingsResponse, UpdateSettingsResponse } from "@zenite/api-client/schemas";

import { callApi } from "./call-api";

export function fetchSettings(signal?: AbortSignal): Promise<Settings> {
  return callApi(() => getSettings(undefined, signal), GetSettingsResponse);
}

export function saveSettings(settings: UpdateSettings): Promise<Settings> {
  return callApi(() => updateSettings(settings), UpdateSettingsResponse);
}
