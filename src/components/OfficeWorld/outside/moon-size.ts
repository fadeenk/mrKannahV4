import { MathUtils, Vector3, type Camera, type Vector4 } from "three";
import { bentOf, growthAt, LensCamera } from "../render/lens.ts";

const [RIGHT, UP] = [23, 21.5].map(MathUtils.degToRad);
export const MOON = new Vector3(-Math.sin(RIGHT) * Math.cos(UP), Math.sin(UP), Math.cos(RIGHT) * Math.cos(UP));
export const MOON_RADIUS = Math.tan(MathUtils.degToRad(8.6));

const BESIDE = 0.05;
const GONE = MathUtils.degToRad(88);

const TAKES = 0.54;

const ahead = new Vector3();

export function moonIn(camera: Camera, to: Vector4): Vector4 {
  const { x, y, z } = ahead.copy(MOON).transformDirection(camera.matrixWorldInverse);
  const [atX, atY] = z < -BESIDE ? [x / -z, y / -z] : [1e3, 1e3];
  if (!(camera instanceof LensCamera)) return to.set(atX, atY, MOON_RADIUS, 0);
  const { aspect, lens } = camera;
  const { tall, usual, open, bend, over } = lens;
  const corner = Math.atan(tall * over * Math.hypot(1, aspect));
  const left = MathUtils.clamp((GONE - Math.acos(MathUtils.clamp(-z, -1, 1))) / (GONE - corner), 0, 1);
  const bent = bentOf(atX, bend);
  const across = Math.min(Math.abs(atX * bent), tall * aspect);
  const size = (tall / usual) * growthAt(across, bend) ** (open * TAKES);
  return to.set(atX * bent, atY * bent, MOON_RADIUS * size, left * left);
}
