import { Text } from "react-native";

import { Swap, type Turn } from "../motion/swap";

import type { CardTone, Quantity } from "./types";

/** Number and unit, in pixels. */
const sizes = {
  hero: ["text-[64px] leading-[68px]", "text-[20px]"],
  panel: ["text-[48px] leading-[52px]", "text-[18px]"],
  output: ["text-[44px] leading-[48px]", "text-[16px]"],
  total: ["text-[48px] leading-[52px]", "text-[16px]"],
  stat: ["text-[32px] leading-[36px]", "text-[14px]"],
} as const;

interface QuantityTextProps {
  quantity: Quantity;
  size: keyof typeof sizes;
  tone?: CardTone;
  /** Goes on after the unit, as in "512 kWh no mês". */
  caption?: string;
  /** Tells a change of period from a new reading. */
  turn?: Turn;
}

/** A big number. It shrinks to fit the card, and grows only a little with the letters of the device. */
export function QuantityText({ quantity, size, tone = "light", caption, turn }: QuantityTextProps) {
  const { value, unit, unitFirst } = quantity;
  const [numberSize, unitSize] = sizes[size];
  const unitStyle = `font-normal ${unitSize} ${tone === "dark" ? "text-muted-on-dark" : "text-ink-muted"}`;
  const after = [unitFirst ? null : unit, caption].filter(Boolean).join(" ");

  return (
    <Swap id={`${value} ${after}`} turn={turn}>
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        maxFontSizeMultiplier={1.3}
        className={`font-light ${numberSize} ${tone === "dark" ? "text-surface" : "text-ink"}`}
      >
        {unitFirst && unit ? <Text className={unitStyle}>{`${unit} `}</Text> : null}
        {value}
        {after ? <Text className={unitStyle}>{` ${after}`}</Text> : null}
      </Text>
    </Swap>
  );
}
