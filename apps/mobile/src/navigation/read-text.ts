/** For what comes from outside the app, as a link or a notice. A parameter repeated in a link comes as a list. */
export function readText(value: unknown): string | undefined {
  return typeof value === "string" ? value : undefined;
}
