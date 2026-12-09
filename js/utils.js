export const byId = id => document.getElementById(id);

export const clamp01 = x => Math.min(1, Math.max(0, x));

/** Smooth 0..1 ramp of `t` between `a` and `b`. */
export const smoothstep = (t, a, b) => {
  const k = clamp01((t - a) / (b - a));
  return k * k * (3 - 2 * k);
};

/** Mixes a #rrggbb color with white. k = 1 is pure white, k = 0 is the original color. */
// color-mix() does not work in canvas on older mobile browsers, so we mix by hand.
export const mixWithWhite = (hex, k) => {
  const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return `rgb(${c.map(v => Math.round(v + (255 - v) * k)).join(",")})`;
};
