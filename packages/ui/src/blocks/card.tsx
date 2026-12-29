import type { PropsWithChildren } from "react";
import { View } from "react-native";

import type { CardSize, CardTone } from "./types";

type CardProps = PropsWithChildren<{
  tone?: CardTone;
  size?: CardSize;
  /** Name of the region, for a screen reader. Empty while it is not known. */
  label?: string;
  className?: string;
}>;

export function Card({ tone = "light", size = "phone", label, className = "", children }: CardProps) {
  const background = tone === "dark" ? "bg-ink" : "bg-surface";
  const padding = size === "panel" ? "gap-4 p-6" : "gap-2.5 p-4";

  return (
    <View
      role={label === undefined ? undefined : "region"}
      aria-label={label}
      className={`rounded-3xl ${background} ${padding} ${className}`}
    >
      {children}
    </View>
  );
}
