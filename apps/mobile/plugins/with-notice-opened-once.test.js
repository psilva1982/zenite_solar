const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const { getConfig } = require("expo/config");

const withNoticeOpenedOnce = require("./with-notice-opened-once");

/** The file that the prebuild of the installed Expo starts from. */
const template = execFileSync(
  "tar",
  ["-xzOf", require.resolve("expo/template.tgz"), "package/android/app/src/main/java/com/helloworld/MainActivity.kt"],
  { encoding: "utf8" },
);

/** Runs the changes of the plugins of a config, as the prebuild does, but over a text. */
async function change(contents, config = withNoticeOpenedOnce({ name: "Zênite", slug: "zenite" })) {
  const file = { language: "kt", contents };
  const { modResults } = await config.mods.android.mainActivity({ ...config, modRequest: {}, modResults: file });
  return modResults.contents;
}

const count = (text, part) => text.split(part).length - 1;

function expectHandledNoticeForgotten(source) {
  const onCreate = source.slice(source.indexOf("override fun onCreate("), source.indexOf("super.onCreate(null)"));
  expect(onCreate).toContain(
    [
      "    if (savedInstanceState != null || (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {",
      '      intent.removeExtra("google.message_id")',
      "    }",
    ].join("\n"),
  );
  expect(count(source, "intent.removeExtra(")).toBe(1);
  expect(count(source, "import android.content.Intent\n")).toBe(1);
}

test("a recreated activity forgets the notice before the package reads it", async () => {
  expect(template).not.toContain("android.content.Intent");

  expectHandledNoticeForgotten(await change(template));
});

test("nothing else changes, and a second run changes nothing", async () => {
  const changed = await change(template);

  const lines = changed.split("\n");
  expect(template.split("\n").filter((line) => !lines.includes(line))).toEqual([]);
  expect(await change(changed)).toBe(changed);
});

test("an import that is already there is not repeated", async () => {
  const source = template.replace("import android.os.Build\n", "import android.content.Intent\nimport android.os.Build\n");

  expectHandledNoticeForgotten(await change(source));
});

test("without the place to change, the prebuild fails and says why", async () => {
  const source = template.replace("super.onCreate(null)", "super.onCreate(savedInstanceState)");

  await expect(change(source)).rejects.toThrow(/^with-notice-opened-once: MainActivity has no "super\.onCreate\(null\)"/);
});

test("the app uses it, together with the other plugins that change the same file", async () => {
  const { exp } = getConfig(path.dirname(require.resolve("../app.config.ts")), { skipSDKVersionRequirement: true, isModdedConfig: true });

  const changed = await change(template, exp);

  expectHandledNoticeForgotten(changed);
  expect(changed).toContain("SplashScreenManager.registerOnActivity(this)");
});

test("the package still recognizes a notice of Firebase by the same extra", () => {
  const root = path.dirname(require.resolve("expo-notifications/package.json"));
  const read = (file) =>
    fs.readFileSync(path.join(root, "android/src/main/java/expo/modules/notifications/service", file), "utf8");

  expect(read("NotificationsService.kt")).toContain('const val GOOGLE_MESSAGE_ID_KEY = "google.message_id"');
  expect(read("delegates/ExpoNotificationLifecycleListener.kt")).toContain("extras.containsKey(GOOGLE_MESSAGE_ID_KEY)");
});
