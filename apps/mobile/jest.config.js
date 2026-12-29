const { androidProject } = require("@zenite/config/jest");

process.env.EXPO_PUBLIC_API_URL = "http://192.168.0.10:8080";

module.exports = androidProject({ "^@/(.*)$": "<rootDir>/src/$1" });
