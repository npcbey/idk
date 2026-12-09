/* Global configuration. Edit values here. */

export const BG_COLOR = "#1d1f2b";
export const LOGO_TEXT = "NPC";          // text shown at the end of the intro

// Images: image1 (front-most) ... imageN (back-most, visible at the end).
// imageN.jpg  -> center is carved out automatically, the one behind shows through.
// imageN.png  -> transparent PNG keeps its own holes.
// imageN.webm -> transparent video (VP8/VP9 + alpha), also keeps its own holes.
export const IMAGE_COUNT = 4;
export const IMAGE_DIR = "assets/images/";
export const IMAGE_PREFIX = "image";
export const LAST_LAYER = IMAGE_COUNT - 1;

// Which file types are tried, in this order (first one found wins).
export const MAIN_EXTENSIONS = ["webm", "png", "jpg"];
export const EXTRA_EXTENSIONS = ["webm", "png", "webp"];

// Extra transparent layers next to any image. Just add the file, no code needed:
//   assets/images/image4-up.webm    -> drawn ON TOP of image4
//   assets/images/image4-down.webm  -> drawn UNDER image4 (visible through its holes)
// Works for every imageN (image1-up, image2-down, ...).
export const EXTRA_SIDES = { up: -1, down: 1 };
// 0 = same plane as its image (same size, moves together, like one picture in layers).
// > 0 = pushed away from the image: up comes closer to the viewer, down goes further back
//       (1 = distance between two images, .35 = slightly apart).
export const EXTRA_OFFSET = 0;

// Videos stay paused (first frame) until their layer gets close, then they start.
// The layer's on-screen scale is used as "closeness": 0.5 = layer is half the screen size.
export const VIDEO_START_SCALE = .5;
export const VIDEO_LOOP = true;

// Phone / tablet detection: touch screen or narrow screen
export const IS_MOBILE =
  matchMedia("(pointer: coarse)").matches || Math.min(innerWidth, innerHeight) < 700;

// Star shape and colors
export const STAR_PATH = "M12 1l2.7 8.2h8.6l-7 5.1 2.7 8.2-7-5.1-7 5.1 2.7-8.2-7-5.1h8.6z";
export const STAR_COLORS = ["#ffb066", "#ff8a8a", "#ff6fb5", "#f857d6", "#e445ee", "#c83cff"];

// ---- Timeline (seconds) ----
export const SCENE_OPEN = 1.7;            // image scene becomes visible
export const SCENE_CLOSE = 11.3;          // image scene is hidden again
export const CAM_START = 1.54;            // forward flight starts with the growing star
export const CAM_END = 8.35;              // forward flight ends
export const RETURN_START = 9.35;         // camera starts flying back
export const RETURN_END = 11.02;          // camera is back
export const CLOSING_STAR_START = 10.96;  // closing star window starts (before TIME_SHIFT)
export const INTRO_END = 13.4;            // intro finishes automatically

// ---- Camera ----
export const CAM_FROM = -.4;
export const CAM_TO = LAST_LAYER + 1.25;
export const CAM_SPEED = (CAM_TO - CAM_FROM) / (CAM_END - CAM_START);
export const FIRST_IMAGE_SCALE = 3.5;     // when layer 1 shrinks to this scale on the way back, the star starts
export const CAMERA_SHAKE = 0;            // 0 = perfectly still
