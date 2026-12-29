import { View } from "react-native";
import { Defs, LinearGradient, Rect, Stop, Svg } from "react-native-svg";

import { colors, RoofImage } from "@zenite/ui";

const HEIGHT = 450;
const IMAGE_SIZE = 560;
const IMAGE_TOP = -120;
const FADE_HEIGHT = 175;

/** Picture behind the top of the login, which fades into the background. It scrolls with the screen. */
export function RoofHeader() {
  return (
    <View className="absolute inset-x-0 top-0 overflow-hidden" style={{ height: HEIGHT }}>
      <RoofImage style={{ position: "absolute", top: IMAGE_TOP, right: 0, width: IMAGE_SIZE, height: IMAGE_SIZE }} />
      <View className="absolute inset-x-0 bottom-0">
        <Svg aria-hidden width="100%" height={FADE_HEIGHT}>
          <Defs>
            <LinearGradient id="roof-fade" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={colors.canvas} stopOpacity={0} />
              <Stop offset="0.42" stopColor={colors.canvas} stopOpacity={0.4} />
              <Stop offset="0.66" stopColor={colors.canvas} stopOpacity={0.82} />
              <Stop offset="0.8" stopColor={colors.canvas} stopOpacity={1} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height={FADE_HEIGHT} fill="url(#roof-fade)" />
        </Svg>
      </View>
    </View>
  );
}
