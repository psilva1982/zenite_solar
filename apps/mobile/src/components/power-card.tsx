import { Text, View } from "react-native";

import type { OverviewView } from "@zenite/core";
import { Card, CurveChart, QuantityText } from "@zenite/ui";

import { PowerTag } from "./power-tag";

interface PowerCardProps {
  power: OverviewView["power"];
}

export function PowerCard({ power: { title, quantity, tag, curve, caption } }: PowerCardProps) {
  return (
    <Card label={title}>
      <View className="flex-row items-start justify-between gap-3">
        <View className="shrink gap-1">
          <Text className="font-normal text-[14px] text-ink-muted">{title}</Text>
          <QuantityText quantity={quantity} size="hero" />
        </View>
        {tag && <PowerTag {...tag} />}
      </View>
      <CurveChart curve={curve} />
      {caption && <Text className="font-normal text-[12px] text-ink-muted">{caption}</Text>}
    </Card>
  );
}
