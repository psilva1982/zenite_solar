const { createEslintConfig } = require("@zenite/config/eslint");

module.exports = createEslintConfig({
  forbiddenImports: ["@zenite/core*", "@zenite/ui*", "react-native", "expo*"],
});
