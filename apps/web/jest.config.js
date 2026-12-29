const { webProject } = require("@zenite/config/jest");

process.env.EXPO_PUBLIC_API_URL = "http://192.168.0.10:8080";

module.exports = webProject(["**/*.test.ts?(x)"], { "^@/(.*)$": "<rootDir>/src/$1" });
