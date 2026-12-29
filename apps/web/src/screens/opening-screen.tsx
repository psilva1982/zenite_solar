import type { PropsWithChildren } from "react";
import { View } from "react-native";

import { useIsSlow } from "@zenite/core";
import { GlowBackground, Logo, SlowHint } from "@zenite/ui";

type OpeningScreenProps = PropsWithChildren<{ isLoading?: boolean }>;

/** Before the panel: waits for the server, or says why it is not there. */
export function OpeningScreen({ isLoading = false, children }: OpeningScreenProps) {
  const isSlow = useIsSlow(isLoading);

  return (
    <View role="main" className="flex-1 items-center justify-center gap-6 p-5">
      <GlowBackground size="panel" />
      <Logo />
      {children}
      <SlowHint visible={isSlow} />
    </View>
  );
}
