const { createEslintConfig } = require("@zenite/config/eslint");

module.exports = createEslintConfig({ forbiddenImports: ["@zenite/mobile*", "react-native-reanimated*"] });
