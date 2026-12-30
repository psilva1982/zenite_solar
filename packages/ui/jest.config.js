const { androidProject, webProject } = require("@zenite/config/jest");

module.exports = { projects: [androidProject(), webProject()] };
