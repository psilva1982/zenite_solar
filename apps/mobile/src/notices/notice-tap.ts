/** Only Android gets notices. On the other platforms, this function does nothing. */
export function watchNoticeTaps(_onTap: (data: unknown) => void): () => void {
  return () => {};
}
