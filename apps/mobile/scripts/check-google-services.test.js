const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const SCRIPT = require.resolve("./check-google-services.js");
const GUIDE = "docs/apps/notices-setup.md";

let project;

beforeEach(() => {
  project = fs.mkdtempSync(path.join(os.tmpdir(), "zenite-"));
  fs.writeFileSync(path.join(project, "package.json"), "{}");
  fs.copyFileSync(require.resolve("../app.config.ts"), path.join(project, "app.config.ts"));
});
afterEach(() => fs.rmSync(project, { recursive: true, force: true }));

const writeFile = (text) => fs.writeFileSync(path.join(project, "google-services.json"), text);

const buildFile = (...packages) =>
  JSON.stringify({
    client: packages.map((name) => ({ client_info: { android_client_info: { package_name: name } } })),
  });

/** Runs it as package.json does, in the folder of the app. Without a variant, it is the real app. */
function check(variant) {
  const env = { ...process.env };
  delete env.APP_VARIANT;
  if (variant) env.APP_VARIANT = variant;
  const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT], { cwd: project, env, encoding: "utf8" });
  return { status, output: stdout + stderr };
}

function expectProblem({ status, output }, text) {
  expect(status).toBe(1);
  expect(output).toContain(text);
  expect(output).toContain(GUIDE);
  // One message, without a stack.
  expect(output.trim().split("\n")).toHaveLength(1);
}

test("the file is missing", () => {
  expectProblem(check(), "não existe");
});

test("the file is not JSON", () => {
  writeFile("{ not json");

  expectProblem(check(), "não é um JSON válido");
});

test.each(["null", "[]", "{}", '{"client":[{}]}', '{"client":[null]}'])("the file is JSON of something else: %s", (text) => {
  writeFile(text);

  expectProblem(check(), "dev.psilva1982.zenite");
});

test.each([
  ["production", undefined, "dev.psilva1982.zenite", "dev.psilva1982.zenite.dev"],
  ["development", "development", "dev.psilva1982.zenite.dev", "dev.psilva1982.zenite"],
])("%s needs its own package", (_, variant, own, other) => {
  writeFile(buildFile(other));
  expectProblem(check(variant), `"${own}"`);

  writeFile(buildFile(other, own));
  expect(check(variant)).toEqual({ status: 0, output: "" });
});
