const { AndroidConfig, CodeGenerator, withMainActivity } = require("expo/config-plugins");

const NAME = "with-notice-opened-once";
const ANCHOR = /super\.onCreate\(null\)/;

/**
 * "google.message_id" is how expo-notifications recognizes a notice of Firebase in the intent, at every onCreate. It keeps
 * only the first one until JavaScript starts, so an old notice would also hide the one just tapped.
 */
const FORGET_HANDLED_NOTICE = `    // Android gives the first intent again when it recreates the activity. The notice in it was already handled.
    if (savedInstanceState != null || (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) {
      intent.removeExtra("google.message_id")
    }`;

/** Without this, a notice that started the app would open again each time Android recreates the activity. */
module.exports = (config) =>
  withMainActivity(config, (modConfig) => {
    modConfig.modResults.contents = forgetHandledNotice(modConfig.modResults.contents);
    return modConfig;
  });

function forgetHandledNotice(source) {
  if (!ANCHOR.test(source)) {
    throw new Error(`${NAME}: MainActivity has no "super.onCreate(null)", so an old notice would open again. Update the plugin.`);
  }
  return CodeGenerator.mergeContents({
    src: AndroidConfig.CodeMod.addImports(source, ["android.content.Intent"], false),
    newSrc: FORGET_HANDLED_NOTICE,
    tag: NAME,
    anchor: ANCHOR,
    offset: 0,
    comment: "    //",
  }).contents;
}
