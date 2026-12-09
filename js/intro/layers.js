/* Loading and preparing the layers (images, transparent PNGs, WebM videos). */
import {
  IMAGE_COUNT, IMAGE_DIR, IMAGE_PREFIX, LAST_LAYER,
  MAIN_EXTENSIONS, EXTRA_EXTENSIONS, EXTRA_SIDES, EXTRA_OFFSET, VIDEO_LOOP,
} from "../config.js";

/* ---------- Loading ---------- */

const loadImage = src => new Promise(resolve => {
  const img = new Image();
  img.onload = () => resolve(img);
  img.onerror = () => resolve(null);
  img.src = src;
});

// Videos live in a tiny invisible box: some mobile browsers refuse to play detached videos.
let holder = null;
function getHolder() {
  if (!holder) {
    holder = document.createElement("div");
    holder.setAttribute("aria-hidden", "true");
    holder.style.cssText =
      "position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none;z-index:-1";
    document.body.appendChild(holder);
  }
  return holder;
}

const loadVideo = src => new Promise(resolve => {
  const video = document.createElement("video");
  video.muted = video.defaultMuted = true;       // muted = autoplay is allowed
  video.loop = VIDEO_LOOP;
  video.playsInline = true;
  video.preload = "auto";
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");

  let done = false;
  const finish = ok => {
    if (done) return;
    done = true;
    clearTimeout(giveUp);
    if (!ok) { video.removeAttribute("src"); video.load(); video.remove(); }
    resolve(ok ? video : null);
  };
  const giveUp = setTimeout(() => finish(video.readyState >= 1), 8000);

  video.addEventListener("loadeddata", () => finish(true), { once: true });
  video.addEventListener("error", () => finish(false), { once: true });
  // iOS often skips "loadeddata" until play(): metadata is enough after a short wait.
  video.addEventListener("loadedmetadata", () => setTimeout(() => finish(true), 1500), { once: true });

  getHolder().appendChild(video);
  video.src = src;
});

/** Tries base.webm, base.png ... in order. Returns { kind, media, transparent } or null. */
async function loadMedia(base, extensions) {
  for (const ext of extensions) {
    const src = `${base}.${ext}`;
    if (ext === "webm") {
      const media = await loadVideo(src);
      if (media) return { kind: "video", media, transparent: true };
    } else {
      const media = await loadImage(src);
      if (media) return { kind: "image", media, transparent: ext !== "jpg" && ext !== "jpeg" };
    }
  }
  return null;
}

/**
 * Loads everything and returns a list of layer entries, nearest to the camera first:
 *   { role: "main" | "extra", main, delta, side, kind, media, transparent }
 * `main`  = index of the image it belongs to, `delta` = depth offset from it
 * (negative = in front of it, positive = behind it).
 */
export async function loadLayers() {
  const jobs = [];
  for (let i = 0; i < IMAGE_COUNT; i++) {
    const base = `${IMAGE_DIR}${IMAGE_PREFIX}${i + 1}`;

    jobs.push(loadMedia(base, MAIN_EXTENSIONS).then(found => ({
      role: "main", main: i, delta: 0, side: 0,
      ...(found || { kind: "image", media: null, transparent: false }), // placeholder when missing
    })));

    for (const [side, direction] of Object.entries(EXTRA_SIDES)) {
      jobs.push(loadMedia(`${base}-${side}`, EXTRA_EXTENSIONS).then(found =>
        found && { role: "extra", main: i, delta: direction * EXTRA_OFFSET, side: direction, ...found }));
    }
  }
  const entries = (await Promise.all(jobs)).filter(Boolean);
  // Same depth (offset 0): the extra layer first, then the image itself.
  return entries.sort((a, b) => (a.main + a.delta) - (b.main + b.delta) || a.side - b.side);
}

/** Stops and removes all videos. */
export function disposeLayers(entries) {
  for (const e of entries) {
    if (e.kind !== "video") continue;
    e.media.pause();
    e.media.removeAttribute("src");
    e.media.load();
    e.media.remove();
    e.playing = false;
  }
}

/* ---------- Drawing ---------- */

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

/** Draws `source` so it covers the whole W x H area (like CSS object-fit: cover). */
function drawCover(g, source, sw, sh, W, H) {
  const s = Math.max(W / sw, H / sh);
  g.drawImage(source, (W - sw * s) / 2, (H - sh * s) / 2, sw * s, sh * s);
}

// Soft edge of the very first layer
function applyFirstLayerMask(g, W, H) {
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(W / 2, H / 2);
  g.globalCompositeOperation = "destination-in";
  drawBlob(g, 0, 0, 1.02, .72, "#000", "rgba(0,0,0,0)");
  g.restore();
}

function copyTo(target, source, w, h) {
  if (target.width !== w || target.height !== h) {
    target.width = w;
    target.height = h;
  }
  const g = target.getContext("2d");
  g.clearRect(0, 0, w, h);
  g.imageSmoothingQuality = "high";
  g.drawImage(source, 0, 0, w, h);
}

/** Refreshes the blurred copy (entry.blur) used for the depth-of-field effect. */
export function updateBlur(entry) {
  const { layer } = entry;
  if (!entry.tiny) entry.tiny = document.createElement("canvas");
  if (!entry.blur) entry.blur = document.createElement("canvas");
  const W = layer.width, H = layer.height;
  copyTo(entry.tiny, layer, Math.max(1, Math.round(W / 14)), Math.max(1, Math.round(H / 14)));
  copyTo(entry.blur, entry.tiny, Math.max(1, Math.round(W / 4)), Math.max(1, Math.round(H / 4)));
}

/**
 * Returns the layer scale from which nothing of the image is inside the screen anymore.
 * Looks at the real pixels (alpha), so a PNG with holes or small parts is handled correctly.
 * Infinity = never fully off-screen, 0 = fully transparent.
 */
function measureExitScale(entry) {
  const tiny = entry.tiny, w = tiny.width, h = tiny.height;
  try {
    const data = tiny.getContext("2d").getImageData(0, 0, w, h).data;
    let nearest = Infinity;   // distance of the closest visible pixel from the center (0..1 = on screen)
    for (let y = 0; y < h; y++) {
      const ny = Math.max(0, Math.abs((y + .5) / h * 2 - 1) - 1 / h);   // minus one pixel: stay safe
      for (let x = 0; x < w; x++) {
        if (data[(y * w + x) * 4 + 3] <= 12) continue;                   // practically transparent
        const nx = Math.max(0, Math.abs((x + .5) / w * 2 - 1) - 1 / w);
        nearest = Math.min(nearest, Math.max(nx, ny));
      }
    }
    if (nearest === Infinity) return 0;
    nearest = Math.max(0, nearest - .06);                                // room for the depth blur
    return nearest > .001 ? 1 / nearest : Infinity;
  } catch {
    return Infinity;   // pixels not readable: never hide by measurement
  }
}

/** Draws the current video frame into entry.layer. Returns false if there is no frame yet. */
export function paintVideoFrame(entry) {
  const video = entry.media, layer = entry.layer;
  if (video.readyState < 2 || !video.videoWidth) return false;
  const g = layer.getContext("2d");
  g.clearRect(0, 0, layer.width, layer.height);
  drawCover(g, video, video.videoWidth, video.videoHeight, layer.width, layer.height);
  if (entry.role === "main" && entry.main === 0) applyFirstLayerMask(g, layer.width, layer.height);
  return true;
}

/**
 * Prepares entry.layer (an offscreen canvas) at size W x H.
 * Images are drawn once here; videos are marked dirty and repainted every frame by the scene.
 */
export function renderLayer(entry, W, H) {
  if (!entry.layer) entry.layer = document.createElement("canvas");
  const layer = entry.layer;
  layer.width = W;
  layer.height = H;
  const g = layer.getContext("2d");
  const isMain = entry.role === "main";

  if (entry.kind === "video") {
    entry.dirty = entry.blurDirty = true;
  } else if (entry.media) {
    const img = entry.media;
    drawCover(g, img, img.naturalWidth || img.width, img.naturalHeight || img.height, W, H);
  } else if (isMain) {
    drawPlaceholder(g, entry.main, W, H);
  }

  if (entry.kind === "image") {
    // Opaque main JPGs get a hole in the middle; PNG / WebM / extra layers keep their own shape.
    if (isMain && !entry.transparent && entry.main < LAST_LAYER) {
      g.save();
      g.translate(W / 2, H / 2);
      g.scale(W / 2, H / 2);
      g.globalCompositeOperation = "source-atop";       // shadow around the hole
      drawBlob(g, 0, 0, .75, .4, "rgba(10,8,20,.65)", "rgba(10,8,20,0)");
      g.globalCompositeOperation = "destination-out";   // carve the center
      drawBlob(g, 0, 0, .45, .68, "#000", "rgba(0,0,0,0)");
      for (let n = 0; n < 9; n++) {
        const angle = n * .698 + entry.main;
        const r = .12 + ((n * 7 + entry.main * 3) % 5) * .012;
        drawBlob(g, Math.cos(angle) * .27, Math.sin(angle) * .27, r, .55, "#000", "rgba(0,0,0,0)");
      }
      g.restore();
    }
    if (isMain && entry.main === 0) applyFirstLayerMask(g, W, H);
  }

  updateBlur(entry);
  // Videos change every frame, so only images are measured.
  entry.exitScale = entry.kind === "image" ? measureExitScale(entry) : Infinity;
}
