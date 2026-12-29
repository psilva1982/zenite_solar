const { createEslintConfig } = require("@zenite/config/eslint");

module.exports = createEslintConfig({ forbiddenImports: ["@zenite/web*", "react-native-reanimated*"] });
