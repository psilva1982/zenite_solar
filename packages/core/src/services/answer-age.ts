/** Longer than the longest interval of the settings, with time left for a slow answer. */
const MAX_AGE_MS = 20 * 60_000;

/** What the app remembers of a call: when the last good answer came, and why the latest attempt failed. */
export interface Answer {
  dataUpdatedAt: number;
  error: unknown;
}

/** True when an answer is too old to talk about now. It happens on coming back to the app, until the new one arrives. */
export function isTooOld(answeredAt: number, now: Date): boolean {
  return now.getTime() - answeredAt > MAX_AGE_MS;
}

/** True when the app shows what it had in memory, because the update failed or has not arrived. */
export function isKept({ dataUpdatedAt, error }: Answer, now: Date): boolean {
  return Boolean(error) || isTooOld(dataUpdatedAt, now);
}
