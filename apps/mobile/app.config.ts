import type { ExpoConfig } from "expo/config";

// Without APP_VARIANT, the app is the real one. The scripts of package.json set it for development.
const isDevelopment = process.env.APP_VARIANT === "development";

const id = isDevelopment ? "dev.psilva1982.zenite.dev" : "dev.psilva1982.zenite";
const canvas = "#F1EFEA";
const accent = "#F08A1C";

/** Public. Without it, the phone does not register to get the notices. */
const EXPO_PROJECT_ID = "0bbab442-b83e-459f-be64-749f03cdc0c4";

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
    googleServicesFile: "./google-services.json",
  },
  ios: { bundleIdentifier: id, supportsTablet: false },
  plugins: [
    "expo-router",
    "expo-font",
    "expo-secure-store",
    ["expo-dev-client", { addGeneratedScheme: isDevelopment }],
    [
      "expo-notifications",
      {
        icon: "./assets/notification-icon.png",
        color: accent,
        defaultChannel: "daily",
        // The entitlement of iOS needs a paid account, and iOS gets no notices.
        enableRemoteNotifications: false,
      },
    ],
    "./plugins/with-notice-opened-once",
    ["expo-splash-screen", { image: "./assets/splash.png", imageWidth: 120, backgroundColor: canvas }],
  ],
  extra: { eas: { projectId: EXPO_PROJECT_ID } },
  experiments: { typedRoutes: true },
};

export default config;
