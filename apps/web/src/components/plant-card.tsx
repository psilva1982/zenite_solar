import { View } from "react-native";

import type { InverterView } from "@zenite/core";
import { Card, Entrance, Heading, RoofImage } from "@zenite/ui";

import { FactList } from "./fact-list";

const TITLE = "Minha usina";

interface PlantCardProps {
  /** Null while the inverter was not read. */
  facts: InverterView["plant"] | null;
  /** Place in the sequence of the page. */
  order: number;
}

export function PlantCard({ facts, order }: PlantCardProps) {
  return (
    <Entrance name="plant" order={order} className="min-w-0 shrink grow basis-[280px]">
      <Card label={TITLE} className="grow gap-4">
        <View className="aspect-[16/10] overflow-hidden rounded-2xl">
          <RoofImage style={{ width: "100%", height: "100%" }} />
        </View>
        <Heading size="panel">{TITLE}</Heading>
        {facts && <FactList rows={facts} />}
      </Card>
    </Entrance>
  );
}
