import { SplashScreen } from "expo-router";
import { useEffect } from "react";
import { Text, View } from "react-native";

import { INVALID_API_URL_TEXT } from "@zenite/core";

/** The app was built with a wrong address, and nothing in the device can fix that. */
export function InvalidServerScreen() {
  useEffect(() => SplashScreen.hide(), []);

  return (
    <View className="flex-1 items-center justify-center bg-canvas px-8">
      <Text role="alert" className="text-center font-normal text-[15px] leading-[22px] text-ink">
        {INVALID_API_URL_TEXT}
      </Text>
    </View>
  );
}
