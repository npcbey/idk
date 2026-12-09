/* The flying-through-images scene (main canvas). */
import {
  LAST_LAYER, IS_MOBILE, SCENE_OPEN, SCENE_CLOSE,
  CAM_START, CAM_END, RETURN_START, RETURN_END, CAMERA_SHAKE, CAMERA_SWAY, VIDEO_START_SCALE, LAYER_FADE_START, LAYER_FADE_END,
} from "../config.js";
import { clamp01, smoothstep } from "../utils.js";
import { loadLayers, renderLayer, paintVideoFrame, updateBlur, disposeLayers } from "./layers.js";
import {
  getCameraPosition, getLastLayerScale, getForwardSpeed, getSway, TIME_SHIFT,
} from "./camera.js";

export function createSceneRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  let entries = [];   // all layers (images, transparent PNGs, videos), nearest first

  const load = async () => { entries = await loadLayers(); };

  // On phones dpr can be 3: 8 large canvases at that resolution would kill memory and smoothness,
  // so both dpr and the total pixel count are capped on phones.
  function getResolutionScale() {
    let scale = Math.min(devicePixelRatio || 1, 1920 / innerWidth);
    if (IS_MOBILE) {
      scale = Math.min(scale, 1.5, Math.sqrt(1.6e6 / (innerWidth * innerHeight)));
      scale = Math.max(scale, .75);
    }
    return scale;
  }

  function build() {
    const scale = getResolutionScale();
    const W = canvas.width = Math.round(innerWidth * scale);
    const H = canvas.height = Math.round(innerHeight * scale);
    for (const e of entries) renderLayer(e, W, H);
  }

  // A video starts when its layer gets close to the camera and pauses again when it is gone.
  function controlVideo(e, scale, visible) {
    const near = visible && scale >= VIDEO_START_SCALE;
    if (near && !e.playing && !(e.retryAt > performance.now())) {
      e.playing = true;
      const attempt = e.media.play();
      if (attempt) attempt.catch(() => { e.playing = false; e.retryAt = performance.now() + 500; });
    } else if (!near && e.playing) {
      e.playing = false;
      e.media.pause();
    }
  }

  // Copies the newest video frame into the layer canvas (only when the frame changed).
  function refreshVideo(e, needBlur) {
    const video = e.media;
    if (video.readyState >= 2 && (e.dirty || video.currentTime !== e.lastTime)) {
      if (paintVideoFrame(e)) {
        e.lastTime = video.currentTime;
        e.dirty = false;
        e.blurDirty = true;
      }
    }
    if (needBlur && e.blurDirty) {
      updateBlur(e);
      e.blurDirty = false;
    }
  }

  function pauseVideos() {
    for (const e of entries) {
      if (e.kind === "video" && e.playing) { e.playing = false; e.media.pause(); }
    }
  }

  function dispose() {
    disposeLayers(entries);
  }

  function drawScene(camera, t, motionBlur = 0, sway = { x: 0, y: 0 }) {
    const W = canvas.width, H = canvas.height;
    const lastLog = getLastLayerScale(camera - LAST_LAYER, t);

    // Far to near. An extra layer (imageN-up) moves with its image,
    // at the same depth or a bit closer (delta < 0).
    for (let k = entries.length - 1; k >= 0; k--) {
      const e = entries[k];
      // last image: no hard stop, grows and slows along a smooth curve
      const baseLog = e.main === LAST_LAYER ? lastLog : camera - e.main;
      const scale = Math.pow(2, baseLog - e.delta);
      const alpha = e.main === LAST_LAYER && e.role === "main"
        ? 1 : 1 - smoothstep(scale, LAYER_FADE_START, LAYER_FADE_END);
      // Hidden once nothing of it is left on the screen (also pauses its video).
      const visible = scale >= .02 && alpha > 0 && scale < e.exitScale;

      if (e.kind === "video") controlVideo(e, scale, visible);
      if (!visible) continue;

      // Parallax: a sideways camera drift moves close layers more than far ones.
      const dx = -sway.x * W * scale, dy = -sway.y * H * scale;
      const x = W * (1 - scale) / 2 + dx, y = H * (1 - scale) / 2 + dy;
      const depthBlur = e.main === LAST_LAYER ? 0 : smoothstep(scale, 1.25, 2.4); // depth of field
      if (e.kind === "video") refreshVideo(e, depthBlur > 0);

      // Motion blur only on far / small layers; close layers stay sharp.
      const farShare = 1 - smoothstep(scale, .72, 1.35);
      const layerMotionBlur = motionBlur * farShare;

      if (depthBlur < 1) {
        const sharpAlpha = alpha * Math.min(1, 2 * (1 - depthBlur));
        ctx.globalAlpha = sharpAlpha;
        ctx.drawImage(e.layer, x, y, W * scale, H * scale);
        if (layerMotionBlur > .001) {
          for (let n = 1; n <= 2; n++) {
            const m = 1 + n * .018 * layerMotionBlur;
            ctx.globalAlpha = sharpAlpha * (.12 * layerMotionBlur);
            ctx.drawImage(e.layer, W * (1 - scale * m) / 2 + dx, H * (1 - scale * m) / 2 + dy, W * scale * m, H * scale * m);
          }
        }
      }
      if (depthBlur > 0) {
        ctx.globalAlpha = alpha * Math.min(1, 2 * depthBlur);
        ctx.drawImage(e.blur, x, y, W * scale, H * scale);
      }
    }
    ctx.globalAlpha = 1;
  }

  function paint(color, alpha, mode = "source-over") {
    if (alpha <= 0) return;
    ctx.globalCompositeOperation = mode;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
  }

  function render(t) {
    const W = canvas.width, H = canvas.height;
    ctx.clearRect(0, 0, W, H);

    // Canvas closes at the same time as the closing star (TIME_SHIFT included)
    const open = t >= SCENE_OPEN && t + TIME_SHIFT < SCENE_CLOSE;
    canvas.style.opacity = open ? 1 : 0;
    if (!open) { pauseVideos(); return; }

    const returning = clamp01((t - RETURN_START) / (RETURN_END - RETURN_START));
    const camera = getCameraPosition(t);

    // Motion blur affects only far image layers, not the whole screen.
    // The forward blur follows the real flight speed (none while standing, full at cruise).
    const arriving = smoothstep(camera, LAST_LAYER - 1.35, LAST_LAYER - .05);
    const forwardBlur = getForwardSpeed(t) * (1 - arriving);
    const returnBlur = smoothstep(returning, .04, .42) * (1 - smoothstep(returning, .72, .98));
    const blur = returning > 0 ? returnBlur * .9 : forwardBlur * .48;
    const sway = getSway(t, CAMERA_SWAY);
    drawScene(camera, t, blur, sway);

    // Color effects
    const vignette = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * .3, W / 2, H / 2, Math.hypot(W, H) / 2);
    vignette.addColorStop(0, "rgba(10,8,20,0)");
    vignette.addColorStop(1, "rgba(10,8,20,.55)");
    paint(vignette, 1);
    paint("#fff", .5 * (t < 2.2 ? 1 - smoothstep(t, 1.95, 2.15) : 0));                              // opening flash
    paint("#ffc08a", .35 * smoothstep(t, 10.45, 10.62) * (1 - smoothstep(t, 10.8, 10.95)), "lighter"); // final light burst
    paint("#8b3fe0", .9 * smoothstep(t, 10.86, 11.02), "color");                                    // turn purple
    paint("#ff4fa0", .25 * smoothstep(t, 10.88, 11.04), "screen");

    // Camera shake (disabled while CAMERA_SHAKE = 0)
    // (slight extra zoom while swaying, so the rolled canvas never shows its corners)
    canvas.style.transform =
      `translate(${Math.sin(t * 1.7) * .7 * CAMERA_SHAKE}%, ${Math.cos(t * 1.3) * .6 * CAMERA_SHAKE}%) ` +
      `rotate(${Math.sin(t * 1.1) * .35 * CAMERA_SHAKE + sway.roll}deg)` +
      (CAMERA_SWAY > 0 ? " scale(1.012)" : "");
  }

  return { load, build, render, dispose };
}
