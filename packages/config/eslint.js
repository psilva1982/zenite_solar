const { defineConfig } = require("eslint/config");
const expo = require("eslint-config-expo/flat");

const fileName = require("./eslint-rules/file-name");

/** @param {string[]} imports */
const forbidImports = (imports) => [
  "error",
  { patterns: imports.map((group) => ({ group: [group], message: "This package must not depend on it." })) },
];

/** @param {{ forbiddenImports?: string[], ignores?: string[] }} [options] */
const createEslintConfig = ({ forbiddenImports = [], ignores = [] } = {}) =>
  defineConfig([
    { ignores: ["dist/**", ".expo/**", "android/**", "ios/**", "src/generated/**", ...ignores] },
    expo,
    {
      settings: { react: { version: "19.3" } },
      plugins: { zenite: { rules: { "file-name": fileName } } },
      rules: {
        "zenite/file-name": "error",
        "import/order": [
          "error",
          {
            groups: ["builtin", "external", "internal", "parent", ["sibling", "index"]],
            pathGroups: [
              { pattern: "@zenite/**", group: "internal", position: "before" },
              { pattern: "@/**", group: "internal" },
            ],
            pathGroupsExcludedImportTypes: ["builtin"],
            "newlines-between": "always",
            alphabetize: { order: "asc", caseInsensitive: true },
          },
        ],
        "no-restricted-imports": forbidImports(forbiddenImports),
        "no-console": "error",
      },
    },
    {
      files: ["**/*.ts", "**/*.tsx"],
      rules: { "@typescript-eslint/no-explicit-any": "error" },
    },
    {
      files: ["**/*.tsx"],
      ignores: ["**/*.test.tsx", "src/gluestack/**"],
      rules: { "react/no-multi-comp": ["error", { ignoreStateless: false }] },
    },
    {
      files: ["**/*.test.js", "**/*.test.ts", "**/*.test.tsx", "**/jest.setup.{js,ts}"],
      languageOptions: {
        globals: Object.fromEntries(
          ["jest", "describe", "test", "it", "expect", "beforeEach", "afterEach", "beforeAll", "afterAll"].map((name) => [name, "readonly"]),
        ),
      },
    },
  ]);

module.exports = { createEslintConfig, forbidImports };
