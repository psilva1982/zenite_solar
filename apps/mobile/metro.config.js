const { getDefaultConfig } = require("expo/metro-config");
const { withNativeWind } = require("nativewind/metro");

// NativeWind counts 14 px per rem on the phone. The design, and the web, count 16: a button of 44 would have 38.
module.exports = withNativeWind(getDefaultConfig(__dirname), { input: "./global.css", inlineRem: 16 });
