const { RuleTester } = require("eslint");

const rule = require("./file-name");

const code = "";
const at = (filename) => ({ code, filename });

new RuleTester().run("file-name", rule, {
  valid: [
    at("src/stat-card.tsx"),
    at("src/stat-card.web.test.tsx"),
    at("src/app/_layout.tsx"),
    at("src/app/+not-found.tsx"),
    at("src/api-url.d.ts"),
    at("jest.config.js"),
  ],
  invalid: ["src/StatCard.tsx", "src/statCard.ts", "src/stat_card.ts", "src/stat-card.Test.tsx"].map((filename) => ({
    ...at(filename),
    errors: [{ messageId: "kebabCase" }],
  })),
});
