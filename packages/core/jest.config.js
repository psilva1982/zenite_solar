const { webProject } = require("@zenite/config/jest");

module.exports = webProject(["**/*.test.ts?(x)"]);
