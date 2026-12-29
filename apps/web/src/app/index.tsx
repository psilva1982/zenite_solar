import { useState } from "react";
import { Text, View } from "react-native";

import { Button, ButtonText } from "@zenite/ui";

export default function Home() {
  const [presses, setPresses] = useState(0);

  return (
    <View className="flex-1 items-center justify-center gap-4 bg-canvas">
      <Text className="font-light text-[32px] text-ink">Zênite</Text>
      <Button variant="accent" onPress={() => setPresses(presses + 1)}>
        <ButtonText>{`Toques: ${presses}`}</ButtonText>
      </Button>
    </View>
  );
}
