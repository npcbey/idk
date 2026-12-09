/* Star animation: six stars merge, then one star opens a window to the images
   and closes again at the end. Drawn on its own canvas. */
import {
  BG_COLOR, IS_MOBILE, STAR_COLORS, STAR_PATH, SCENE_OPEN, CLOSING_STAR_START,
} from "../config.js";
import { clamp01, smoothstep, mixWithWhite } from "../utils.js";
import { TIME_SHIFT } from "./camera.js";

// Closing star size curve: [time, scale]
const CLOSING_CURVE = [
  [10.96, 300], [11.0, 100], [11.1, 21], [11.2, 11.3], [11.3, 2.5], [11.4, .85], [11.5, .65],
];

function closingScale(t) {
  for (let i = 1; i < CLOSING_CURVE.length; i++) {
    const [a, x] = CLOSING_CURVE[i - 1], [b, y] = CLOSING_CURVE[i];
    if (t <= b) return x * Math.pow(y / x, clamp01((t - a) / (b - a)));
  }
  return CLOSING_CURVE[CLOSING_CURVE.length - 1][1];
}

// The moment the six stars become one: the star "pops" bigger and a haze gathers around it.
const MERGE_AT = 1.5;      // seconds: stars are (almost) on top of each other
const POP = 1.2;           // extra size of the merged star (1.2 = 2.2x, with a little overshoot)

// 0 before the merge, shoots up fast, overshoots slightly, settles at 1
function pop(t) {
  const x = clamp01((t - MERGE_AT) / .22);
  if (x <= 0) return 0;
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

// Haze around the merging star: builds up while the stars come together, fades while the window opens
const mistAt = t => smoothstep(t, 1.3, 1.54) * (1 - smoothstep(t, 1.7, 1.95));

const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16 & 255},${n >> 8 & 255},${n & 255},${a})`;
};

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

  // Soft glow cloud at the merge point plus a light ring that expands when the stars merge.
  // `size` = size of the merged star, `mist` = cloud strength 0..1, `pulse` = ring progress 0..1.
  function drawMist(cx, cy, size, mist, pulse) {
    const W = innerWidth, H = innerHeight, maxR = Math.max(W, H);
    ctx.save();
    ctx.globalCompositeOperation = "lighter";
    if (mist > .001) {
      const r = Math.min(size * 3.1, maxR);
      const cloud = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
      cloud.addColorStop(0, "rgba(255,160,230,.36)");
      cloud.addColorStop(.4, "rgba(215,95,240,.24)");
      cloud.addColorStop(1, "rgba(170,50,230,0)");
      ctx.globalAlpha = mist;
      ctx.fillStyle = cloud;
      ctx.fillRect(0, 0, W, H);
    }
    if (pulse > 0 && pulse < 1) {
      const e = 1 - Math.pow(1 - pulse, 3);
      const r = Math.min(size * (2 + 7 * e), maxR);
      const ring = ctx.createRadialGradient(cx, cy, r * .55, cx, cy, r);
      ring.addColorStop(0, "rgba(255,200,240,0)");
      ring.addColorStop(.65, "rgba(255,190,240,.45)");
      ring.addColorStop(1, "rgba(255,120,220,0)");
      ctx.globalAlpha = 1 - pulse;
      ctx.fillStyle = ring;
      ctx.fillRect(0, 0, W, H);
    }
    ctx.restore();
  }

  // Star-shaped window: dark outside, glowing edge, shows the scene inside
  function drawWindow(cx, cy, size, glow, darkOutside, pixelRatio, fx) {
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
    if (fx) drawMist(cx, cy, fx.size, fx.mist, fx.pulse);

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

    // The merged star pops bigger the moment the stars come together
    const popSize = size * (1 + POP * pop(t));
    const pulse = clamp01((t - MERGE_AT) / .4);

    // 1) Six stars appear, turn white and merge quickly
    if (t < 1.54) {
      const whiteness = smoothstep(t, .6, 1);
      const spread = z => 1 - smoothstep(z, 1.3, 1.54); // 1: apart, 0: merged
      const sp = spread(t), converge = 1 - sp;

      // Haze: one soft cloud holding the stars together (tightens as they merge),
      // plus a colored glow around every star
      const cloud = smoothstep(t, .2, .75);
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.translate(cx, cy);
      ctx.scale(1, .55);
      const rx = gap * (.9 + 2.9 * sp) + size * 1.5 * converge;
      const body = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      body.addColorStop(0, "rgba(235,125,240,.42)");
      body.addColorStop(.5, "rgba(190,70,235,.2)");
      body.addColorStop(1, "rgba(170,50,230,0)");
      ctx.globalAlpha = cloud * (.55 + .45 * converge);
      ctx.fillStyle = body;
      ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
      ctx.restore();

      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      for (let i = 0; i < 6; i++) {
        const visible = smoothstep(t, .15 + i * .04, .4 + i * .04);
        const x = cx + (i - 2.5) * gap * sp, r = size * (1.4 + 1.3 * converge);
        const haze = ctx.createRadialGradient(x, cy, 0, x, cy, r);
        haze.addColorStop(0, rgba(STAR_COLORS[i], .55));
        haze.addColorStop(1, rgba(STAR_COLORS[i], 0));
        ctx.globalAlpha = visible * (.4 + .3 * converge);
        ctx.fillStyle = haze;
        ctx.fillRect(x - r, cy - r, r * 2, r * 2);
      }
      ctx.restore();
      drawMist(cx, cy, popSize, mistAt(t), pulse);

      for (let i = 0; i < 6; i++) {
        const visible = smoothstep(t, .15 + i * .04, .4 + i * .04);
        const color = mixWithWhite(STAR_COLORS[i], whiteness);
        const x = cx + (i - 2.5) * gap * sp;
        const trail = (i - 2.5) * gap * (spread(t - .05) - sp);
        ctx.shadowColor = STAR_COLORS[i];
        ctx.shadowBlur = (18 - 12 * whiteness) * pixelRatio;
        if (Math.abs(trail) < 1) {
          drawStar(x, cy, popSize, color, visible);
        } else {
          ctx.shadowBlur = 0;
          const trailCount = IS_MOBILE ? 9 : 16;
          for (let n = 0; n < trailCount; n++) {
            drawStar(x + trail * n / (trailCount - 1), cy, popSize, color, .2);
          }
        }
      }
      ctx.shadowBlur = 0;
    }
    // 2) The single star grows, turns transparent and opens onto the images
    else if (t < 2.25) {
      const burst = clamp01((t - SCENE_OPEN) / .4);
      const grown = popSize * Math.pow(200, smoothstep(burst, 0, 1));
      const glow = smoothstep(t, 1.56, 1.76) * (1 - smoothstep(t, 2.0, 2.22));
      drawWindow(cx, cy, grown, glow, t >= SCENE_OPEN, pixelRatio, { size: popSize, mist: mistAt(t), pulse });
      drawStar(cx, cy, grown, "#fff", 1 - smoothstep(t, 1.7, 1.85));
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
