import type { PropsWithChildren } from "react";
import { RefreshControl, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../theme/tokens";

import { GlowBackground } from "./glow-background";

type ScreenProps = PropsWithChildren<{
  /** Room for what floats at the bottom, as the navigation bar. */
  bottomSpace?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
}>;

const TOP_MARGIN = 12;
const BOTTOM_MARGIN = 16;

/** Background, margins and scroll of a screen of the phone. */
export function Screen({ bottomSpace = 0, refreshing = false, onRefresh, children }: ScreenProps) {
  const { top, bottom } = useSafeAreaInsets();

  return (
    <View className="flex-1 bg-canvas">
      <GlowBackground />
      <ScrollView
        testID="screen"
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          flexGrow: 1,
          gap: 14,
          paddingHorizontal: 16,
          paddingTop: top + TOP_MARGIN,
          paddingBottom: bottom + bottomSpace + BOTTOM_MARGIN,
        }}
        refreshControl={
          onRefresh && (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.accent]}
              tintColor={colors.accent}
              progressViewOffset={top}
            />
          )
        }
      >
        {children}
      </ScrollView>
    </View>
  );
}
