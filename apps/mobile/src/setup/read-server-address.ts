import { readApiUrl } from "@zenite/core";

/** Address of the API, or null when this build has a wrong one. The real app only accepts HTTPS. */
export function readServerAddress(): string | null {
  try {
    return readApiUrl(process.env.EXPO_PUBLIC_API_URL, { requireHttps: !__DEV__ });
  } catch {
    return null;
  }
}
