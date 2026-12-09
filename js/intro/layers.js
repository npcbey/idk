/* Loading and preparing the image layers (offscreen canvases). */
import { IMAGE_COUNT, IMAGE_DIR, IMAGE_PREFIX, LAST_LAYER } from "../config.js";

const loadImage = src => new Promise(resolve => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

/** Loads image1..imageN. Tries .png first (transparent), then .jpg. */
export function loadImages() {
  return Promise.all(Array.from({ length: IMAGE_COUNT }, async (_, i) => {
    const base = `${IMAGE_DIR}${IMAGE_PREFIX}${i + 1}`;
    const png = await loadImage(`${base}.png`);
    if (png) return { img: png, transparent: true };
    return { img: await loadImage(`${base}.jpg`), transparent: false };
  }));
}

function drawBlob(g, x, y, r, innerStop, color, outerColor) {
  const gradient = g.createRadialGradient(x, y, 0, x, y, r);
  gradient.addColorStop(0, color);
  gradient.addColorStop(innerStop, color);
  gradient.addColorStop(1, outerColor);
  g.fillStyle = gradient;
  g.beginPath();
  g.arc(x, y, r, 0, 7);
  g.fill();
}

// Placeholder scene shown when an image is missing
function drawPlaceholder(g, i, W, H) {
  const [a, b] = [["#16204a", "#c0392b"], ["#1e4d1a", "#f39c12"], ["#7a5a1e", "#f0dc8a"],
                  ["#5f86c8", "#ff8fb8"], ["#2a0f0a", "#ff7a1a"]][i % 5];
  g.fillStyle = a;
  g.fillRect(0, 0, W, H);
  g.fillStyle = b;
  const u = Math.max(W, H * .6); // keep shapes visible on portrait screens
  for (let n = 0; n < 60; n++) {
    g.globalAlpha = .35 + (n % 4) * .18;
    g.beginPath();
    g.ellipse((n * 0.618 % 1) * W, (n * 0.377 % 1) * H, u * (.015 + n % 5 * .012), u * .012, n * 1.3, 0, 7);
    g.fill();
  }
  g.globalAlpha = 1;
  g.fillStyle = "#fff";
  g.textAlign = "center";
  g.font = `900 ${Math.min(W * .045, H * .06) + (W < 700 ? W * .03 : 0)}px Arial`;
  g.fillText(`IMAGE ${i + 1}`, W / 2, H * (i === LAST_LAYER ? .55 : .17));
}

function makeScaledCopy(source, W, H) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(W));
  c.height = Math.max(1, Math.round(H));
  const g = c.getContext("2d");
  g.imageSmoothingQuality = "high";
  g.drawImage(source, 0, 0, c.width, c.height);
  return c;
}

/**
 * Draws layer `index` into `layer` (a canvas) at size W x H.
 * Returns a blurred copy used for the depth-of-field effect when close to the camera.
 */
export function renderLayer(layer, entry, index, W, H) {
  layer.width = W;
  layer.height = H;
  const g = layer.getContext("2d");
  const { img, transparent } = entry;

  if (img) {
    const s = Math.max(W / img.width, H / img.height);
    g.drawImage(img, (W - img.width * s) / 2, (H - img.height * s) / 2, img.width * s, img.height * s);
  } else {
    drawPlaceholder(g, index, W, H);
  }

  g.save();
  g.translate(W / 2, H / 2);
  g.scale(W / 2, H / 2);
  if (!transparent && index < LAST_LAYER) {
    g.globalCompositeOperation = "source-atop";       // shadow around the hole
    drawBlob(g, 0, 0, .75, .4, "rgba(10,8,20,.65)", "rgba(10,8,20,0)");
    g.globalCompositeOperation = "destination-out";   // carve the center
    drawBlob(g, 0, 0, .45, .68, "#000", "rgba(0,0,0,0)");
    for (let n = 0; n < 9; n++) {
      const angle = n * .698 + index;
      const r = .12 + ((n * 7 + index * 3) % 5) * .012;
      drawBlob(g, Math.cos(angle) * .27, Math.sin(angle) * .27, r, .55, "#000", "rgba(0,0,0,0)");
    }
  }
  if (index === 0) {
    g.globalCompositeOperation = "destination-in";
    drawBlob(g, 0, 0, 1.02, .72, "#000", "rgba(0,0,0,0)");
  }
  g.restore();

  return makeScaledCopy(makeScaledCopy(layer, W / 14, H / 14), W / 4, H / 4);
}
