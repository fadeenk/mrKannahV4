import { MathUtils, Vector3, type Camera, type Vector4 } from "three";
import { bentOf, growthAt, LensCamera } from "../render/lens.ts";

/** Where the moon stands, and how a picture shows it. Plain numbers, so that a test can read them. */

/** Degrees to the right of the balcony's middle, and up from the horizon: low enough to see from under the slab. */
const [RIGHT, UP] = [23, 21.5].map(MathUtils.degToRad);
export const MOON = new Vector3(-Math.sin(RIGHT) * Math.cos(UP), Math.sin(UP), Math.cos(RIGHT) * Math.cos(UP));
/** Half its width in the middle of the picture, as a tangent. The real moon has a quarter of a degree. */
export const MOON_RADIUS = Math.tan(MathUtils.degToRad(8.6));

/** Nearer than this to the plane through the eye, the moon has no place in the picture. */
const BESIDE = 0.05;
/** Degrees off the middle of the picture from which on the light around the moon goes by the real angle alone. */
const GONE = MathUtils.degToRad(88);

/** The moon's part of the growth of the city toward the edge, as a power. At the horizon the city grows a little more. */
const TAKES = 0.54;

const ahead = new Vector3();

/**
 * The moon in the picture that a camera shows. `x` and `y` are its middle, as tangents, and `z` is half its width there. A
 * boost makes it larger, so that it keeps its pixels. Outdoors the city still grows a little toward the edge of the picture;
 * the moon takes its part of that, so that it changes neither much on the screen nor much beside the towers. `w` is how much the
 * light around it goes by the picture too. It falls from 1 to 0 between the corner of the picture and the plane through the
 * eye, where the picture has no more place for a direction.
 */
export function moonIn(camera: Camera, to: Vector4): Vector4 {
  const { x, y, z } = ahead.copy(MOON).transformDirection(camera.matrixWorldInverse);
  const [atX, atY] = z < -BESIDE ? [x / -z, y / -z] : [1e3, 1e3];
  // The six cameras of a reflection. Their pictures have to fit together at the edges.
  if (!(camera instanceof LensCamera)) return to.set(atX, atY, MOON_RADIUS, 0);
  const { aspect, lens } = camera;
  const { tall, usual, open, bend, over } = lens;
  const corner = Math.atan(tall * over * Math.hypot(1, aspect));
  const left = MathUtils.clamp((GONE - Math.acos(MathUtils.clamp(-z, -1, 1))) / (GONE - corner), 0, 1);
  const bent = bentOf(atX, bend);
  // Beyond the edge of the picture it grows no more.
  const across = Math.min(Math.abs(atX * bent), tall * aspect);
  const size = (tall / usual) * growthAt(across, bend) ** (open * TAKES);
  return to.set(atX * bent, atY * bent, MOON_RADIUS * size, left * left);
}
