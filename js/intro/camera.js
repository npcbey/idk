/* Camera path and timing helpers for the intro. */
import {
  CAM_START, CAM_END, CAM_FROM, CAM_TO, CAM_SPEED, CAMERA_ACCEL,
  RETURN_START, RETURN_END, FIRST_IMAGE_SCALE,
  CLOSING_STAR_START, LAST_LAYER,
} from "../config.js";
import { clamp01 } from "../utils.js";

// Forward flight: starts from a standstill and eases into cruise speed (right after the star
// opens), cruises, then brakes in a controlled way near the target.
const ACCEL_END = CAMERA_ACCEL;   // flight share (0..1) where the speed-up ends
const BRAKE_START = .78;          // flight share where braking starts
// Cruise speed so that the whole flight covers exactly CAM_FROM..CAM_TO
const CRUISE = 2 / (1 + BRAKE_START - ACCEL_END);

const flightShare = t => clamp01((t - CAM_START) / (CAM_END - CAM_START));

export function getForwardPosition(t) {
  const k = flightShare(t);
  const a = ACCEL_END, b = BRAKE_START;
  let progress;
  if (k < a) {                                     // speed-up: smoothstep velocity
    const x = k / a;
    progress = CRUISE * a * (x * x * x - x * x * x * x / 2);
  } else if (k <= b) {                             // cruise
    progress = CRUISE * (a / 2 + (k - a));
  } else {                                         // brake: velocity falls linearly to zero
    const u = (k - b) / (1 - b);
    progress = CRUISE * (a / 2 + (b - a) + (1 - b) * (u - .5 * u * u));
  }
  return CAM_FROM + (CAM_TO - CAM_FROM) * progress;
}

/** Forward flight speed, 0 = standing, 1 = cruise. Used for motion blur and sway. */
export function getForwardSpeed(t) {
  const k = flightShare(t);
  if (k < ACCEL_END) {
    const x = k / ACCEL_END;
    return x * x * (3 - 2 * x);
  }
  return k <= BRAKE_START ? 1 : 1 - (k - BRAKE_START) / (1 - BRAKE_START);
}

// Gentle hand-held feel: slow drift and roll that grow with speed and die out when the camera stops.
// x / y are fractions of the screen at layer scale 1, roll is in degrees.
const SWAY_X = .014, SWAY_Y = .009, SWAY_ROLL = .4;
export function getSway(t, amount) {
  const e = t < RETURN_START ? getForwardSpeed(t) * amount : 0;
  return {
    x: Math.sin(t * .85) * SWAY_X * e,
    y: Math.sin(t * 1.25 + 1.3) * SWAY_Y * e,
    roll: Math.sin(t * .6 + .5) * SWAY_ROLL * e,
  };
}

// Return flight: smootherstep, speed is ~0 at start and end.
export function getReturnProgress(t) {
  const k = clamp01((t - RETURN_START) / (RETURN_END - RETURN_START));
  return k * k * k * (k * (k * 6 - 15) + 10);
}

export function getReturnPosition(t) {
  const end = getForwardPosition(CAM_END);
  return end - (end + .1) * getReturnProgress(t);
}

export function getCameraPosition(t) {
  return t > RETURN_START ? getReturnPosition(t) : getForwardPosition(t);
}

// Last image: grows with the camera, eases out after LAST_X0 (no sudden stop),
// then keeps drifting very slowly until the return flight starts.
const LAST_X0 = -2;                    // depth where easing starts (smaller = earlier)
const LAST_XE = CAM_TO - LAST_LAYER;   // depth where the camera ends
const LAST_SCALE = 1.25;               // final size multiplier of the last image
const LAST_DRIFT = .06;                // slow drift speed at the end (0 = full stop)

/** x = camera depth - LAST_LAYER. Returns log2 of the scale. */
export function getLastLayerScale(x, t) {
  const L = LAST_XE - LAST_X0;
  const D = Math.log2(LAST_SCALE) - LAST_X0;
  let s = x;
  if (x > LAST_X0) {
    const k = clamp01((x - LAST_X0) / L), k2 = k * k, k3 = k2 * k;
    s = LAST_X0 + (k3 - 2 * k2 + k) * L + (k3 - k2) * L * LAST_DRIFT + (-2 * k3 + 3 * k2) * D;
  }
  // Drift fades in while the camera brakes (no stop-and-restart).
  const brakeT = CAM_START + BRAKE_START * (CAM_END - CAM_START);
  const duration = CAM_END - brakeT;
  const z = Math.min(t, RETURN_START);
  const u = clamp01((z - brakeT) / duration);
  const drift = duration * u * u / 2 + Math.max(0, z - CAM_END);
  return s + LAST_DRIFT * CAM_SPEED * drift;
}

// Time at which layer 1 becomes visible on the way back
function findFirstImageTime() {
  for (let t = RETURN_START; t <= RETURN_END; t += .005) {
    if (Math.pow(2, getReturnPosition(t)) < FIRST_IMAGE_SCALE) return t;
  }
  return RETURN_END;
}

/** Closing star + logo timing is moved earlier by this many seconds. */
export const TIME_SHIFT = Math.max(0, CLOSING_STAR_START - findFirstImageTime());
