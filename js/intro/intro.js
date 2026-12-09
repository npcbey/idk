/* Intro controller: wires DOM, renderers, playback loop, skip and resize. */
import { LOGO_TEXT, RETURN_START, INTRO_END } from "../config.js";
import { byId, smoothstep } from "../utils.js";
import { TIME_SHIFT } from "./camera.js";
import { createStarRenderer } from "./stars.js";
import { createSceneRenderer } from "./scene.js";
import { createLogoRenderer } from "./logo.js";

/**
 * @param {{ onComplete?: () => void }} options
 */
export function initIntro({ onComplete } = {}) {
  const root = byId("intro");
  const note = byId("intro-note");
  const skipButton = byId("intro-skip");

  const stars = createStarRenderer(byId("star-canvas"));
  const scene = createSceneRenderer(byId("scene-canvas"));
  const logo = createLogoRenderer(byId("intro-logo"), LOGO_TEXT);

  let finished = false;
  let startTime = null;

  function renderFrame(t) {
    stars.render(t);
    scene.render(t);
    logo.render(t + TIME_SHIFT);
    // Note: appears with the stars, fades while the images open
    note.style.opacity = smoothstep(t, .15, 1.4) * (1 - smoothstep(t, 1.7, 2.2));
    // Skip button disappears once the camera starts returning
    if (t >= RETURN_START) skipButton.classList.add("is-hidden");
  }

  function unlockScroll() {
    document.documentElement.classList.remove("intro-playing");
    document.body.classList.remove("intro-playing");
    document.documentElement.style.overflow = "auto";
    document.body.style.overflow = "visible";
    root.removeEventListener("transitionend", onTransitionEnd);
  }

  function onTransitionEnd(e) {
    if (e.target === root && e.propertyName === "opacity") unlockScroll();
  }

  function finish() {
    if (finished) return;
    finished = true;
    scene.dispose();   // stop videos, free memory

    root.classList.add("is-done");
    onComplete?.();

    // Scrolling unlocks only after the intro has fully faded out.
    root.addEventListener("transitionend", onTransitionEnd);
    // Fallback: never leave the page locked if the transition event does not fire.
    setTimeout(unlockScroll, 700);
  }

  function tick(timestamp) {
    if (finished) return;
    if (startTime === null) startTime = timestamp;
    const t = (timestamp - startTime) / 1000;
    renderFrame(t);
    if (t > INTRO_END) finish();
    else requestAnimationFrame(tick);
  }

  // Resize: on phones the address bar opening/closing also fires "resize".
  // Rebuilding layers every time would stutter, so it is debounced and
  // only runs on real changes (rotation, width).
  let lastWidth = innerWidth, lastHeight = innerHeight, resizeTimer = 0;
  function handleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (finished) return;
      const dw = Math.abs(innerWidth - lastWidth);
      const dh = Math.abs(innerHeight - lastHeight);
      if (dw < 2 && dh < lastHeight * .2) return; // just the address bar
      lastWidth = innerWidth;
      lastHeight = innerHeight;
      scene.build();
    }, 150);
  }

  skipButton.addEventListener("click", finish);

  // iOS Safari: dragging a finger during the intro must not move the page
  root.addEventListener("touchmove", e => e.preventDefault(), { passive: false });

  // Intro starts only after the page, fonts and images are loaded
  const pageLoaded = new Promise(resolve => {
    if (document.readyState === "complete") resolve();
    else addEventListener("load", resolve, { once: true });
  });

  Promise.all([scene.load(), pageLoaded, document.fonts.ready]).then(() => {
    lastWidth = innerWidth;
    lastHeight = innerHeight;
    scene.build();
    addEventListener("resize", handleResize);
    addEventListener("orientationchange", handleResize);
    requestAnimationFrame(tick);
  });
}
