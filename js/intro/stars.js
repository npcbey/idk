/* Star animation: six stars merge, then one star opens a window to the images
   and closes again at the end. Drawn on its own canvas. */
import {
  BG_COLOR, IS_MOBILE, STAR_COLORS, STAR_PATH, SCENE_OPEN, CAM_START, CLOSING_STAR_START,
} from "../config.js";
import { clamp01, smoothstep, mixWithWhite } from "../utils.js";
import { TIME_SHIFT } from "./camera.js";

// Closing star size curve: [time, scale]
const CLOSING_CURVE = [
  [10.96, 300], [11.0, 100], [11.1, 21], [11.2, 11.3], [11.3, 2.5], [11.4, .85], [11.5, .65],
];

// The opening plays the closing star backwards: closing time CLOSING_END maps to CAM_START,
// CLOSING_STAR_START maps to OPEN_END.
const CLOSING_END = 11.86;
const OPEN_END = CAM_START + (CLOSING_END - CLOSING_STAR_START);
const CLOSING_REST = CLOSING_CURVE[CLOSING_CURVE.length - 1][1]; // size of the small star at the end

function closingScale(t) {
  for (let i = 1; i < CLOSING_CURVE.length; i++) {
    const [a, x] = CLOSING_CURVE[i - 1], [b, y] = CLOSING_CURVE[i];
    if (t <= b) return x * Math.pow(y / x, clamp01((t - a) / (b - a)));
  }
  return CLOSING_CURVE[CLOSING_CURVE.length - 1][1];
}

// On narrow (portrait) screens the star is relatively larger, otherwise it stays tiny.
const baseStarSize = W => W < 700 ? Math.max(24, W * .075) : Math.max(22, W * .031);

export function createStarRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  const starShape = new Path2D(STAR_PATH);

  // Star centered at (x, y) with width `size` (the 24x24 drawing is centered at 12, 12.5)
  function drawStar(x, y, size, fill, alpha) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    ctx.scale(size / 22, size / 22);
    ctx.translate(-12, -12.5);
    ctx.fillStyle = fill;
    ctx.fill(starShape);
    ctx.restore();
  }

  // Star-shaped window: dark outside, glowing edge, shows the scene inside
  function drawWindow(cx, cy, size, glow, darkOutside, pixelRatio) {
    const W = innerWidth, H = innerHeight;
    if (darkOutside) {
      ctx.globalAlpha = 1;
      ctx.fillStyle = BG_COLOR;
      ctx.fillRect(0, 0, W, H);
    }

    const radius = Math.min(size * 2.6, Math.max(W, H));
    const halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius);
    halo.addColorStop(0, "rgba(255,90,170,.45)");
    halo.addColorStop(.4, "rgba(170,50,230,.18)");
    halo.addColorStop(1, "rgba(170,50,230,0)");
    ctx.globalAlpha = glow;
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);

    const gradient = ctx.createLinearGradient(2, 6, 22, 18);
    gradient.addColorStop(0, "#ffb03d");
    gradient.addColorStop(.5, "#ff3d9a");
    gradient.addColorStop(1, "#a51cff");

    // Rays fading outward (skipping steps for performance, more on phones)
    const step = IS_MOBILE ? 4 : 3;
    for (let n = 28; n >= 1; n -= step) {
      drawStar(cx, cy, size * (1 + n * .045), gradient, .36 * (1 - n / 29) * glow);
    }

    if (darkOutside) {
      ctx.globalCompositeOperation = "destination-out";
      drawStar(cx, cy, size, "#000", 1);
      ctx.globalCompositeOperation = "source-over";
    }

    const k = size / 22;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(k, k);
    ctx.translate(-12, -12.5);
    ctx.globalAlpha = glow;
    ctx.lineJoin = "round";
    // Fade the expensive shadow out as the star grows (lighter on phones)
    ctx.shadowColor = "#ff4fb8";
    ctx.shadowBlur = (IS_MOBILE ? 16 : 28) * pixelRatio * (1 - smoothstep(size, W * .15, W * .6));
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 6 / k;
    ctx.stroke(starShape);
    ctx.strokeStyle = "rgba(255,255,255,.85)";
    ctx.lineWidth = 1.5 / k;
    ctx.stroke(starShape);
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function render(t) {
    const pixelRatio = Math.min(devicePixelRatio || 1, IS_MOBILE ? 1.5 : 2);
    const W = innerWidth, H = innerHeight;
    if (canvas.width !== Math.round(W * pixelRatio) || canvas.height !== Math.round(H * pixelRatio)) {
      canvas.width = Math.round(W * pixelRatio);
      canvas.height = Math.round(H * pixelRatio);
    }
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const cx = W / 2, cy = H / 2;
    const size = baseStarSize(W), gap = size * 1.4;

    // 1) Six stars appear, turn white and merge quickly
    if (t < 1.54) {
      const whiteness = smoothstep(t, .6, 1);
      const spread = z => 1 - smoothstep(z, 1.3, 1.54); // 1: apart, 0: merged
      for (let i = 0; i < 6; i++) {
        const visible = smoothstep(t, .15 + i * .04, .4 + i * .04);
        const color = mixWithWhite(STAR_COLORS[i], whiteness);
        const x = cx + (i - 2.5) * gap * spread(t);
        const trail = (i - 2.5) * gap * (spread(t - .05) - spread(t));
        ctx.shadowColor = STAR_COLORS[i];
        ctx.shadowBlur = (18 - 12 * whiteness) * pixelRatio;
        if (Math.abs(trail) < 1) {
          drawStar(x, cy, size, color, visible);
        } else {
          ctx.shadowBlur = 0;
          const trailCount = IS_MOBILE ? 9 : 16;
          for (let n = 0; n < trailCount; n++) {
            drawStar(x + trail * n / (trailCount - 1), cy, size, color, .2);
          }
        }
      }
      ctx.shadowBlur = 0;
    }
    // 2) Reverse of the closing star: the white star turns into a star-shaped window that grows
    // (same curve and timing as the closing, played backwards) until it opens onto the images.
    else if (t < OPEN_END) {
      const ts = CLOSING_END - (t - CAM_START);          // closing time, running backwards
      const scaled = size * closingScale(ts) / CLOSING_REST; // starts at the merged star's size
      const glow = smoothstep(ts, CLOSING_STAR_START, 11.04) * (1 - smoothstep(ts, 11.2, 11.38));
      drawWindow(cx, cy, scaled, glow, t >= SCENE_OPEN, pixelRatio);
      if (ts > 11.08) { // the inside of the window lightens up, revealing the scene
        drawStar(cx, cy, scaled, BG_COLOR, smoothstep(ts, 11.08, 11.28));
        drawStar(cx, cy, scaled, "#fff", smoothstep(ts, 11.24, 11.42));
      }
    }
    // 3) At the end the window closes, a small white star remains.
    // Started TIME_SHIFT seconds earlier: the star begins the moment image 1 appears.
    else if (t + TIME_SHIFT >= CLOSING_STAR_START && t + TIME_SHIFT < 11.9) {
      const ts = t + TIME_SHIFT;
      const scaled = size * closingScale(ts);
      const glow = smoothstep(ts, CLOSING_STAR_START, 11.04) * (1 - smoothstep(ts, 11.2, 11.38));
      drawWindow(cx, cy, scaled, glow, true, pixelRatio);
      if (ts > 11.08) { // the inside of the window darkens
        drawStar(cx, cy, scaled, BG_COLOR, smoothstep(ts, 11.08, 11.28));
        drawStar(cx, cy, scaled, "#fff", smoothstep(ts, 11.24, 11.42) * (1 - smoothstep(ts, 11.66, 11.86)));
      }
    }
  }

  return { render };
}
