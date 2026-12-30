import { Text } from "react-native";

import type { OverviewView } from "@zenite/core";
import { CurveChart } from "@zenite/ui";

import { PanelSection } from "./panel-section";

interface TodayCurveCardProps {
  power: OverviewView["power"];
  /** Place in the sequence of the page. */
  order: number;
}

export function TodayCurveCard({ power: { curve, curveTitle, curveSubtitle, caption }, order }: TodayCurveCardProps) {
  return (
    <PanelSection title={curveTitle} subtitle={curveSubtitle} basis={360} grow={2} order={order}>
      <CurveChart curve={curve} height={160} />
      {caption && <Text className="font-normal text-[13px] text-ink-muted">{caption}</Text>}
    </PanelSection>
  );
}
