import { View } from "react-native";
import { Defs, LinearGradient, Rect, Stop, Svg } from "react-native-svg";

import { colors, RoofImage } from "@zenite/ui";

const IMAGE_SIZE = 560;
/** From the top of the parent, enough to pass the clock of any device. */
const IMAGE_TOP = -168;
const FADE_HEIGHT = 150;

/**
 * Picture behind the top of the login. It fades into the background before its parent ends, so what comes after the
 * parent is never over the picture. It scrolls with the screen.
 */
export function RoofHeader() {
  return (
    <View className="absolute -inset-x-4 bottom-0 overflow-hidden" style={{ top: IMAGE_TOP, maxHeight: IMAGE_SIZE }}>
      <RoofImage style={{ position: "absolute", top: 0, right: 0, width: IMAGE_SIZE, height: IMAGE_SIZE }} />
      <View className="absolute inset-x-0 bottom-0">
        <Svg aria-hidden width="100%" height={FADE_HEIGHT}>
          <Defs>
            <LinearGradient id="roof-fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.canvas} stopOpacity={0} />
              <Stop offset="0.25" stopColor={colors.canvas} stopOpacity={0.12} />
              <Stop offset="0.5" stopColor={colors.canvas} stopOpacity={0.42} />
              <Stop offset="0.72" stopColor={colors.canvas} stopOpacity={0.76} />
              <Stop offset="0.88" stopColor={colors.canvas} stopOpacity={0.95} />
              <Stop offset="1" stopColor={colors.canvas} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={FADE_HEIGHT} fill="url(#roof-fade)" />
        </Svg>
      </View>
    </View>
  );
}
