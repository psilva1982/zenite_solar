import { MarkerFace } from "./marker-face";
import type { MarkerState } from "./use-marker";

interface MarkerProps {
  marker: MarkerState;
  className: string;
}

/** Background of the chosen option. It goes before the options, in the same parent, to be drawn under them. */
export function Marker({ marker, className }: MarkerProps) {
  const box = marker.current === null ? undefined : marker.boxes[marker.current];
  return box ? <MarkerFace marker={marker} box={box} className={className} /> : null;
}
