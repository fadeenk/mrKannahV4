import { MathUtils, PerspectiveCamera, type Vector2, type Vector3 } from "three";

/*
 * A flat picture draws what stands at its sides larger than in its middle, and a wide lens makes that strong: a tower grows by
 * two thirds on its way to the edge. Outdoors the lens is therefore longer, and the picture is bent a little: it is thrown on
 * an upright cylinder around the eye and from there on a plane, from a point `bend` behind the eye (the Panini projection).
 * Upright lines stay straight, and so do lines through the middle. The scene is still drawn flat, a little wider than it shows
 * (`over`); the last pass bends it. A place in the picture is a tangent: 1 is 45 degrees off the middle.
 */

/** Half the view from the middle to the top of the picture, as a tangent. In a high window it opens until it shows ACROSS. */
const ROOM = Math.tan(MathUtils.degToRad(30));
const OUTDOORS = Math.tan(MathUtils.degToRad(23));
/** At least this much to each side, so that an upright phone sees where it flies. */
const ACROSS = Math.tan(MathUtils.degToRad(22));
/** Outdoors at most this much to each side: more would grow at the edge, or need too strong a bend. */
const WIDEST = 0.8;
/** The part of the width in which things may grow, and how much. */
const WATCHED = 0.8;
const GROWS = 1.155;

/** How far the flat picture has a place that the bent one shows at `x`, as a factor on both its numbers. */
export function flatOf(x: number, bend: number): number {
  const k = (x / (bend + 1)) ** 2;
  const cos = (Math.sqrt(1 + k * (1 - bend * bend)) - k * bend) / (k + 1);
  return (bend + cos) / ((bend + 1) * cos);
}

/** The way back: a factor on both numbers of a place in the flat picture, `x` across. */
export const bentOf = (x: number, bend: number): number => (bend + 1) / (1 + bend * Math.hypot(1, x));

/** How wide a thing shows at `x` of the bent picture, against its width in the middle. */
export function growthAt(x: number, bend: number): number {
  const cos = 1 / Math.hypot(1, x * flatOf(x, bend));
  return ((bend + 1) * (bend * cos + 1)) / (bend + cos) ** 2;
}

/** The least bend that keeps things at the side of a picture of this half width in proportion. */
function bendFor(across: number): number {
  let [low, high] = [0, 1];
  if (growthAt(across * WATCHED, low) <= GROWS) return low;
  for (let i = 0; i < 20; i++) {
    const middle = (low + high) / 2;
    if (growthAt(across * WATCHED, middle) > GROWS) low = middle;
    else high = middle;
  }
  return high;
}

/** Half the view up and to the side in a window of this shape, indoors (`open` 0) or outdoors (1), as tangents. */
export function tallIn(aspect: number, open = 0): number {
  const least = ACROSS / aspect;
  const room = Math.max(ROOM, least);
  return open === 0 ? room : MathUtils.lerp(room, Math.max(Math.min(OUTDOORS, WIDEST / aspect), least), open);
}

/** What the lens of the world's camera shows. The follow camera sets it; everything that asks what is where reads it. */
export class Lens {
  /** Half the view from the middle to the top of the picture, as a tangent. */
  tall = ROOM;
  /** The same without a boost. */
  usual = ROOM;
  /** 0 indoors, 1 outdoors, and between them on the way through the window. */
  open = 0;
  bend = 0;
  /** The flat picture reaches this much farther than the bent one, on every side. */
  over = 1;
  /** `over` when the lens is all the way outdoors. */
  overOutdoors = 1;
  /** The flat picture reaches as far indoors: its buffers then keep one size, and nothing stops on the way through the window. */
  spare = false;
  /** The part of the flat picture that shows, on every side of the middle of the view. */
  seen = 1;
  private aspect = 0;
  private bendOutdoors = 0;

  /** Sets the lens, and the flat view of the camera with it. `boost` opens it by this factor. */
  set(camera: PerspectiveCamera, open: number, boost: number): void {
    const { aspect } = camera;
    if (this.aspect !== aspect) {
      this.aspect = aspect;
      const across = tallIn(aspect, 1) * aspect;
      this.bendOutdoors = bendFor(across);
      this.overOutdoors = flatOf(across, this.bendOutdoors);
    }
    this.open = open;
    this.usual = tallIn(aspect, open);
    this.tall = this.usual * boost;
    this.bend = this.bendOutdoors * open;
    // An open panel moves the middle of the view aside, and then one side reaches farther.
    const aside = 1 + Math.abs(camera.view?.offsetX ?? 0) * 2;
    const needed = flatOf(this.tall * aspect * aside, this.bend);
    this.over = this.spare ? Math.max(needed, this.overOutdoors) : needed;
    this.seen = needed / this.over;
    const fov = MathUtils.radToDeg(2 * Math.atan(this.tall * this.over));
    if (Math.abs(fov - camera.fov) < 1e-4) return;
    camera.fov = fov;
    camera.updateProjectionMatrix();
  }
}

/** The camera of the world. Its matrices belong to the flat picture; `lens` says what of it the visitor sees. */
export class LensCamera extends PerspectiveCamera {
  readonly lens = new Lens();

  /** Where the middle of the view is in the window, -1..1 with Y up. */
  middle(to: Vector2): Vector2 {
    const { elements } = this.projectionMatrix;
    return to.set(-elements[8], -elements[9]);
  }

  /** From a place in the window, -1..1 with Y up, to the same place in the flat picture, which the matrices know. */
  toFlat<T extends Vector2 | Vector3>(place: T): T {
    const { tall, bend, over } = this.lens;
    return this.bring(place, (x) => flatOf(x * tall * this.aspect, bend) / over);
  }

  /** From a place in the flat picture to the window. */
  toWindow<T extends Vector2 | Vector3>(place: T): T {
    const { tall, bend, over } = this.lens;
    return this.bring(place, (x) => bentOf(x * tall * over * this.aspect, bend) * over);
  }

  private bring<T extends Vector2 | Vector3>(place: T, by: (x: number) => number): T {
    const { elements } = this.projectionMatrix;
    const [x, y] = [place.x + elements[8], place.y + elements[9]];
    const factor = by(x);
    place.x = x * factor - elements[8];
    place.y = y * factor - elements[9];
    return place;
  }
}
