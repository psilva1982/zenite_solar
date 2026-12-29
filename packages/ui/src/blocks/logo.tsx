import { Text, View } from "react-native";
import { Circle, Path, Svg } from "react-native-svg";

import { colors } from "../theme/tokens";

interface LogoProps {
  size?: number;
}

export function Logo({ size = 32 }: LogoProps) {
  return (
    <View className="flex-row items-center gap-2.5">
      <Svg aria-hidden width={size} height={size} viewBox="0 0 32 32">
        <Circle cx={16} cy={16} r={16} fill={colors.ink} />
        <Circle cx={16} cy={17} r={6} fill={colors.accent} />
        <Path d="M6 23h20" stroke={colors.ink} strokeWidth={3} />
        <Path d="M16 5v3M8 9l2 2M24 9l-2 2" stroke={colors.accent} strokeWidth={2} strokeLinecap="round" />
      </Svg>
      <Text className="font-medium text-[22px] text-ink">Zênite</Text>
    </View>
  );
}
