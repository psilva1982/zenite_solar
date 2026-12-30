// Reanimated asks the browser for the setting of reduced motion as soon as it is imported, and jsdom has no answer.
window.matchMedia ??= () => ({
  matches: false,
  addEventListener() {},
  removeEventListener() {},
  addListener() {},
  removeListener() {},
});
