import { router, Tabs } from "expo-router";

import { MainNav } from "@/navigation/main-nav";

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ headerShown: false }} tabBar={() => <MainNav onNavigate={(href) => router.navigate(href)} />}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="history" />
      <Tabs.Screen name="inverter" />
      <Tabs.Screen name="settings" />
    </Tabs>
  );
}
