import type { PropsWithChildren } from "react";
import { KeyboardAvoidingView, RefreshControl, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "../theme/tokens";

import { GlowBackground } from "./glow-background";

type ScreenProps = PropsWithChildren<{
  /** Room for what floats at the bottom, as the navigation bar. */
  bottomSpace?: number;
  refreshing?: boolean;
  onRefresh?: () => void;
  /** The content goes up to the top edge, under the clock of the device. For a screen that begins with a picture. */
  isFullBleed?: boolean;
  /** False in a tab: the background is one for all of them, and stays still while they change. */
  hasBackground?: boolean;
}>;

/** Space between the items of a screen. */
export const SCREEN_GAP = 14;
const TOP_MARGIN = 12;
const BOTTOM_MARGIN = 16;

/** Background, margins and scroll of a screen of the phone. */
export function Screen({
  bottomSpace = 0,
  refreshing = false,
  onRefresh,
  isFullBleed = false,
  hasBackground = true,
  children,
}: ScreenProps) {
  const { top, bottom } = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView behavior="padding" className="flex-1">
      {hasBackground && <GlowBackground />}
      <ScrollView
        testID="screen"
        keyboardShouldPersistTaps="handled"
        // Android lights the bar whenever a tab comes back, and it would cross the window with the screen.
        showsVerticalScrollIndicator={hasBackground}
        style={{ marginTop: isFullBleed ? 0 : top }}
        contentContainerStyle={{
          flexGrow: 1,
          gap: SCREEN_GAP,
          paddingHorizontal: 16,
          paddingTop: (isFullBleed ? top : 0) + TOP_MARGIN,
          paddingBottom: bottom + bottomSpace + BOTTOM_MARGIN,
        }}
        refreshControl={
          onRefresh && (
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={[colors.accent]}
              tintColor={colors.accent}
            />
          )
        }
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
