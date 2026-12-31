const fs = require("node:fs");
const path = require("node:path");

const { getConfig } = require("expo/config");

const GUIDE = "Veja docs/apps/notices-setup.md.";

/**
 * Without its own google-services.json, the app has no notices, and the build fails with a message that does not help.
 * The path and the package come from app.config.ts, which reads APP_VARIANT.
 */
function findProblem(projectRoot) {
  const { android } = getConfig(projectRoot, { skipSDKVersionRequirement: true, skipPlugins: true }).exp;
  const file = path.resolve(projectRoot, android.googleServicesFile);
  const name = path.relative(projectRoot, file);
  if (!fs.existsSync(file)) return `O arquivo ${name} não existe em apps/mobile.`;

  let services;
  try {
    services = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return `O arquivo ${name} não é um JSON válido.`;
  }
  const clients = Array.isArray(services?.client) ? services.client : [];
  const packages = clients.map((client) => client?.client_info?.android_client_info?.package_name);
  return packages.includes(android.package) ? null : `O arquivo ${name} não tem o aplicativo "${android.package}".`;
}

const problem = findProblem(process.cwd());
if (problem) {
  process.stderr.write(`${problem} ${GUIDE}\n`);
  process.exitCode = 1;
}
