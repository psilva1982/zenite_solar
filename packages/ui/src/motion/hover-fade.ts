/** Colors change slowly under the mouse, on the web. The time is the one of `durations.fade`. */
export const HOVER_FADE = "web:transition-[color,background-color] web:duration-[180ms]";

/** Fades under the mouse. Not for the face of a `Touch`, which has its own opacity. */
export const HOVER_DIM = "web:transition-opacity web:duration-[180ms] web:hover:opacity-80";
