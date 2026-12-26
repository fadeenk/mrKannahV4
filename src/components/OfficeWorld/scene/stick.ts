/** What on-screen controls ask of the drone. They write it, and the pilot input adds it to the keys. */
export type Stick = {
  /** -1..1 each, in the drone's view. */
  forward: number;
  right: number;
  up: number;
  boost: boolean;
  /** Turn since the last frame, radians; the pilot input takes it and sets it back to 0. */
  yaw: number;
  pitch: number;
  /** Hears where the flying thumb is, so that the page can draw the stick under it; null when it lifts. */
  onThumb: ((thumb: Thumb | null) => void) | null;
};

/** The middle of the floating stick in the window, and how far the thumb is from it, CSS pixels. */
export type Thumb = { x: number; y: number; dx: number; dy: number };

export function createStick(): Stick {
  return { forward: 0, right: 0, up: 0, boost: false, yaw: 0, pitch: 0, onThumb: null };
}

/** Thumb travel for full speed, CSS pixels. */
export const STICK_REACH = 52;
/** Share of the travel that does nothing, so a resting thumb and a tap do not fly. */
const DEAD = 0.15;
/** Above 1, the first part of the travel is for slow and exact flight. */
const CURVE = 1.35;
/** Radians of turn per pixel of a finger. */
const FINGER_TURN = 0.0055;

/** The flight that a thumb this far from the middle of the stick asks for. */
export function pushStick(dx: number, dy: number): { forward: number; right: number } {
  const far = Math.hypot(dx, dy);
  const travel = Math.min(1, (far / STICK_REACH - DEAD) / (1 - DEAD));
  if (travel <= 0) return { forward: 0, right: 0 };
  const share = travel ** CURVE / far;
  return { forward: -dy * share, right: dx * share };
}

/** Turns the view with a finger: it looks to where the finger goes, as in games with two thumbs. */
export function turnStick(stick: Stick, dx: number, dy: number): void {
  stick.yaw -= dx * FINGER_TURN;
  stick.pitch -= dy * FINGER_TURN;
}

/** Whether a finger that lands here flies: the left half, as high as a thumb reaches. */
export function underLeftThumb(x: number, y: number, width: number, height: number): boolean {
  return x < width / 2 && y > height * (height > width ? 0.5 : 0.25);
}

/**
 * Runs `letGo` when the page may never hear that a finger lifted: another app or tab comes in front, or the
 * device turns and every finger is suddenly somewhere else.
 */
export function onFingersLost(letGo: () => void, signal: AbortSignal): void {
  window.addEventListener("blur", letGo, { signal });
  document.addEventListener("visibilitychange", letGo, { signal });
  window.matchMedia("(orientation: portrait)").addEventListener("change", letGo, { signal });
}
