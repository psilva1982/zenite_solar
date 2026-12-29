const { createEslintConfig } = require("@zenite/config/eslint");

module.exports = createEslintConfig({ forbiddenImports: ["@zenite/mobile*"] });
