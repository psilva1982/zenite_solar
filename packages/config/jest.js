const compiled = [
  "(jest-)?react-native",
  "@react-native",
  "expo",
  "@expo",
  "@expo-google-fonts",
  "nativewind",
  "@gluestack-ui",
  "standard-navigation",
  "@zenite",
];

// pnpm nests packages in node_modules/.pnpm/<name>/node_modules/<name>: only the last folder matters.
const transformIgnorePatterns = [`/node_modules/(?!\\.pnpm/)(?!(${compiled.join("|")}))`];

/** Jest does not compile the classes of Tailwind. */
const styles = { "\\.css$": require.resolve("./style-mock.js") };

/** Animations run in the tests, with the clock of Jest. */
const motion = {
  resolver: require.resolve("./jest-resolver.js"),
  setupFilesAfterEnv: [require.resolve("./jest-motion.js")],
};

/**
 * The tests of the apps open the whole app, and GitHub Actions runs those of both at the same time. The clock of the
 * tests is fake, so this limit only ends a test that hangs.
 */
const testTimeout = 30_000;

/** The aliases are the ones of the app, as in its tsconfig.json. */
const androidProject = (aliases = {}) => ({
  preset: "jest-expo/android",
  ...motion,
  testTimeout,
  moduleNameMapper: { ...require("jest-expo/android/jest-preset").moduleNameMapper, ...styles, ...aliases },
  transformIgnorePatterns,
  testPathIgnorePatterns: ["/node_modules/", "\\.web\\.test\\."],
});

const webProject = (testMatch = ["**/*.web.test.ts?(x)"], aliases = {}) => ({
  preset: "jest-expo/web",
  ...motion,
  testTimeout,
  setupFiles: [...require("jest-expo/web/jest-preset").setupFiles, require.resolve("./jest-match-media.js")],
  testMatch,
  transformIgnorePatterns,
  moduleNameMapper: {
    ...require("jest-expo/web/jest-preset").moduleNameMapper,
    // Metro replaces this module on the web; Jest needs to be told.
    "^@react-native/assets-registry/registry$": "react-native-web/dist/modules/AssetRegistry",
    ...styles,
    ...aliases,
  },
});

module.exports = { androidProject, webProject };
