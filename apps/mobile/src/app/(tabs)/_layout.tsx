import { router, Tabs } from "expo-router";
import { useWindowDimensions, View } from "react-native";

import { GlowBackground, useIsStill } from "@zenite/ui";

import { MainNav } from "@/navigation/main-nav";
import { tabTransition } from "@/navigation/tab-transition";

const sceneStyle = { backgroundColor: "transparent" };

/** The background belongs to all the tabs, and stays still while they change. */
export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const isStill = useIsStill();

  return (
    <View className="flex-1">
      <GlowBackground />
      <Tabs
        screenOptions={{ headerShown: false, sceneStyle, ...tabTransition({ width, isStill }) }}
        tabBar={() => <MainNav onNavigate={(href) => router.navigate(href)} />}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="history" />
        <Tabs.Screen name="inverter" />
        <Tabs.Screen name="settings" />
      </Tabs>
    </View>
  );
}
