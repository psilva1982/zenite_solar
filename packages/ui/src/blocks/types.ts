import type { colors } from "../theme/tokens";

/** The blocks declare the shapes that they draw. The views of @zenite/core have the same shapes. */
export interface Quantity {
  value: string;
  unit: string;
  unitFirst?: boolean;
}

export interface Note {
  /** Goes before the highlight. */
  lead?: string;
  strong: string | null;
  text: string;
  /** Longer text, for the panel. */
  panelText?: string;
}

export interface Row {
  label: string;
  value: string;
  accent?: boolean;
}

export type CardTone = "light" | "dark";

/** "phone" follows the screens of the mobile app, and "panel" the ones of the web app. */
export type CardSize = "phone" | "panel";

export type StateTone = "ok" | "warning" | "danger" | "idle";

export type ColorName = keyof typeof colors;
