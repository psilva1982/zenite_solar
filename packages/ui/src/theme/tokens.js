/** Colors of the design. Classes get them from the Tailwind preset, SVG elements directly. */
const colors = {
  canvas: "#F1EFEA",
  paper: "#FBFAF8",
  glow: "#F9CF94",
  "glow-soft": "#F6E3C4",
  surface: "#FFFFFF",
  ink: "#171614",
  "ink-muted": "#5F5A53",
  "ink-disabled": "#8A857D",
  "muted-on-dark": "#C9C3BA",
  accent: "#F08A1C",
  "accent-on-dark": "#F5A54A",
  "accent-text": "#B45A00",
  bar: "#F8D9A8",
  "curve-fill": "#FBE3BF",
  line: "#E7E3DC",
  "line-on-dark": "#3A3733",
  ok: "#1E8E4E",
  danger: "#B3261E",
};

/** Each weight is its own family, because Android does not pick a weight inside a family loaded at runtime. */
const fontFamily = {
  light: ["Outfit_300Light"],
  normal: ["Outfit_400Regular"],
  medium: ["Outfit_500Medium"],
  semibold: ["Outfit_600SemiBold"],
};

module.exports = { colors, fontFamily };
