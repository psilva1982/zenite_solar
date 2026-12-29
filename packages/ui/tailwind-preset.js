const { colors, fontFamily } = require("./src/theme/tokens");

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [],
  presets: [require("nativewind/preset")],
  // The weight comes with the family. A fontWeight on top of it makes Android embolden the text again.
  corePlugins: { fontWeight: false },
  theme: {
    fontFamily,
    extend: { colors },
  },
};
