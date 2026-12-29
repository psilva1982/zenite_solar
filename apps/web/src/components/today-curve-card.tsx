import { Text } from "react-native";

import type { OverviewView } from "@zenite/core";
import { CurveChart } from "@zenite/ui";

import { PanelSection } from "./panel-section";

interface TodayCurveCardProps {
  power: OverviewView["power"];
}

export function TodayCurveCard({ power: { curve, caption } }: TodayCurveCardProps) {
  return (
    <PanelSection title="Curva de hoje" subtitle="Potência do amanhecer até agora, em kW" basis={360} grow={2}>
      <CurveChart curve={curve} height={160} />
      {caption && <Text className="font-normal text-[13px] text-ink-muted">{caption}</Text>}
    </PanelSection>
  );
}
