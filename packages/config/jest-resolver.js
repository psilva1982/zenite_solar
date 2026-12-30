const reactNative = require(require("jest-expo/android/jest-preset").resolver);
const reanimated = require("react-native-reanimated/jest/resolver");

/** The resolver of Reanimated takes the place of the one of React Native, and the tests need both. */
module.exports = (request, options) =>
  reanimated(request, {
    ...options,
    defaultResolver: (path, own) => reactNative(path, { ...own, defaultResolver: options.defaultResolver }),
  });
