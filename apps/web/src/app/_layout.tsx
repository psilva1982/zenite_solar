import "../../global.css";

import { Slot } from "expo-router";

import { useAppFonts } from "@zenite/ui";

export default function RootLayout() {
  return useAppFonts() ? <Slot /> : null;
}
