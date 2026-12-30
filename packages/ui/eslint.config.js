const { createEslintConfig, forbidImports } = require("@zenite/config/eslint");

const looseColor = "Literal[value=/^#[0-9a-fA-F]{3,8}$/]";
const forbiddenImports = ["@zenite/core*", "@zenite/api-client*", "@/*", "expo-router*"];

module.exports = [
  ...createEslintConfig({ forbiddenImports }),
  {
    files: ["src/blocks/**", "src/charts/**", "src/gluestack/**"],
    rules: { "no-restricted-syntax": ["error", { selector: looseColor, message: "Use a color of src/theme/tokens.js." }] },
  },
  {
    // Everything that moves is made of the pieces of src/motion, so that it all moves in the same way.
    files: ["src/**"],
    ignores: ["src/motion/**", "src/testing/**"],
    rules: { "no-restricted-imports": forbidImports([...forbiddenImports, "react-native-reanimated*"]) },
  },
];
