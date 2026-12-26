export type Stick = {
  forward: number;
  right: number;
  up: number;
  boost: boolean;
  yaw: number;
  pitch: number;
  onThumb: ((thumb: Thumb | null) => void) | null;
};

export type Thumb = { x: number; y: number; dx: number; dy: number };

export function createStick(): Stick {
  return { forward: 0, right: 0, up: 0, boost: false, yaw: 0, pitch: 0, onThumb: null };
}

export const STICK_REACH = 52;
const DEAD = 0.15;
const CURVE = 1.35;
const FINGER_TURN = 0.0055;

export function pushStick(dx: number, dy: number): { forward: number; right: number } {
  const far = Math.hypot(dx, dy);
  const travel = Math.min(1, (far / STICK_REACH - DEAD) / (1 - DEAD));
  if (travel <= 0) return { forward: 0, right: 0 };
  const share = travel ** CURVE / far;
  return { forward: -dy * share, right: dx * share };
}

export function turnStick(stick: Stick, dx: number, dy: number): void {
  stick.yaw -= dx * FINGER_TURN;
  stick.pitch -= dy * FINGER_TURN;
}

export function underLeftThumb(x: number, y: number, width: number, height: number): boolean {
  return x < width / 2 && y > height * (height > width ? 0.5 : 0.25);
}

export function onFingersLost(letGo: () => void, signal: AbortSignal): void {
  window.addEventListener("blur", letGo, { signal });
  document.addEventListener("visibilitychange", letGo, { signal });
  window.matchMedia("(orientation: portrait)").addEventListener("change", letGo, { signal });
}
