const { createEslintConfig } = require("@zenite/config/eslint");

const looseColor = "Literal[value=/^#[0-9a-fA-F]{3,8}$/]";

module.exports = [
  ...createEslintConfig({ forbiddenImports: ["@zenite/core*", "@zenite/api-client*", "@/*", "expo-router*"] }),
  {
    files: ["src/blocks/**", "src/charts/**", "src/gluestack/**"],
    rules: { "no-restricted-syntax": ["error", { selector: looseColor, message: "Use a color of src/theme/tokens.js." }] },
  },
];
