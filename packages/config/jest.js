const compiled = [
  "(jest-)?react-native",
  "@react-native",
  "expo",
  "@expo",
  "@expo-google-fonts",
  "nativewind",
  "@gluestack-ui",
  "@zenite",
];

// pnpm nests packages in node_modules/.pnpm/<name>/node_modules/<name>: only the last folder matters.
const transformIgnorePatterns = [`/node_modules/(?!\\.pnpm/)(?!(${compiled.join("|")}))`];

const androidProject = () => ({
  preset: "jest-expo/android",
  transformIgnorePatterns,
  testPathIgnorePatterns: ["/node_modules/", "\\.web\\.test\\."],
});

const webProject = (testMatch = ["**/*.web.test.ts?(x)"]) => ({
  preset: "jest-expo/web",
  testMatch,
  transformIgnorePatterns,
  moduleNameMapper: {
    ...require("jest-expo/web/jest-preset").moduleNameMapper,
    // Metro replaces this module on the web; Jest needs to be told.
    "^@react-native/assets-registry/registry$": "react-native-web/dist/modules/AssetRegistry",
  },
});

module.exports = { androidProject, webProject };
