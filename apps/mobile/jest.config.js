const { androidProject } = require("@zenite/config/jest");

process.env.EXPO_PUBLIC_API_URL = "http://192.168.0.10:8080";

module.exports = androidProject({
  "^@/(.*)$": "<rootDir>/src/$1",
  // The test tools of Expo Router ask for a Reanimated that does not move. They get the real one.
  "^react-native-reanimated/mock$": "<rootDir>/src/testing/real-reanimated.js",
  "^react-native-worklets/src/mock$": "<rootDir>/src/testing/real-worklets.js",
});
