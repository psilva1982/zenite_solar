const { createEslintConfig } = require("@zenite/config/eslint");

module.exports = createEslintConfig({
  forbiddenImports: ["@zenite/ui*", "react-native", "react-native-*", "expo", "expo-*"],
});
