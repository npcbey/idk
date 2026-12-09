/* Final logo text: drawn top to bottom, neon glow fades out. */
import { smoothstep } from "../utils.js";

export function createLogoRenderer(el, text) {
  const label = el.firstElementChild;
  label.textContent = text;

  /** t must already include TIME_SHIFT. */
  function render(t) {
    const reveal = smoothstep(t, 11.45, 11.85);   // drawn from top to bottom
    const glow = 1 - smoothstep(t, 12.1, 13.0);   // neon glow fades out
    const fadeIn = smoothstep(t, 11.65, 11.95);   // letters appear

    el.style.opacity = reveal > 0 ? 1 : 0;
    el.style.clipPath = reveal < 1 ? `inset(-60px -60px ${100 - reveal * 100}% -60px)` : "none";
    el.style.transform = `scale(${.94 + .06 * smoothstep(t, 11.45, 12.1)})`;

    label.style.opacity = fadeIn;
    label.style.textShadow =
      `0 0 ${18 * glow}px rgba(255,170,50,${glow}), ` +
      `0 0 ${34 * glow}px rgba(240,50,220,${.8 * glow}), ` +
      `0 0 ${8 * glow}px rgba(255,255,255,${.7 * glow})`;
  }

  return { render };
}
