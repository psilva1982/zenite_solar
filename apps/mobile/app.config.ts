import type { ExpoConfig } from "expo/config";

// Without APP_VARIANT, the app is the real one. The scripts of package.json set it for development.
const isDevelopment = process.env.APP_VARIANT === "development";

const id = isDevelopment ? "dev.psilva1982.zenite.dev" : "dev.psilva1982.zenite";
const canvas = "#F1EFEA";

const config: ExpoConfig = {
  name: isDevelopment ? "Zênite Dev" : "Zênite",
  slug: "zenite",
  scheme: isDevelopment ? "zenite-dev" : "zenite",
  version: "1.0.0",
  platforms: ["android", "ios"],
  orientation: "portrait",
  userInterfaceStyle: "light",
  icon: "./assets/icon.png",
  android: {
    package: id,
    adaptiveIcon: { foregroundImage: "./assets/adaptive-icon.png", backgroundColor: canvas },
  },
  ios: { bundleIdentifier: id, supportsTablet: false },
  plugins: [
    "expo-router",
    "expo-font",
    "expo-secure-store",
    ["expo-dev-client", { addGeneratedScheme: isDevelopment }],
    ["expo-splash-screen", { image: "./assets/splash.png", imageWidth: 120, backgroundColor: canvas }],
  ],
  experiments: { typedRoutes: true },
};

export default config;
