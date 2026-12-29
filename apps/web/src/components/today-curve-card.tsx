import { Text } from "react-native";

import type { OverviewView } from "@zenite/core";
import { CurveChart } from "@zenite/ui";

import { PanelSection } from "./panel-section";

interface TodayCurveCardProps {
  power: OverviewView["power"];
}

export function TodayCurveCard({ power: { curve, curveTitle, curveSubtitle, caption } }: TodayCurveCardProps) {
  return (
    <PanelSection title={curveTitle} subtitle={curveSubtitle} basis={360} grow={2}>
      <CurveChart curve={curve} height={160} />
      {caption && <Text className="font-normal text-[13px] text-ink-muted">{caption}</Text>}
    </PanelSection>
  );
}
