import { MathUtils, PerspectiveCamera, type Vector2, type Vector3 } from "three";

const ROOM = Math.tan(MathUtils.degToRad(30));
const OUTDOORS = Math.tan(MathUtils.degToRad(23));
const ACROSS = Math.tan(MathUtils.degToRad(22));
const WIDEST = 0.8;
const WATCHED = 0.8;
const GROWS = 1.155;

export function flatOf(x: number, bend: number): number {
  const k = (x / (bend + 1)) ** 2;
  const cos = (Math.sqrt(1 + k * (1 - bend * bend)) - k * bend) / (k + 1);
  return (bend + cos) / ((bend + 1) * cos);
}

export const bentOf = (x: number, bend: number): number => (bend + 1) / (1 + bend * Math.hypot(1, x));

export function growthAt(x: number, bend: number): number {
  const cos = 1 / Math.hypot(1, x * flatOf(x, bend));
  return ((bend + 1) * (bend * cos + 1)) / (bend + cos) ** 2;
}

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

export function tallIn(aspect: number, open = 0): number {
  const least = ACROSS / aspect;
  const room = Math.max(ROOM, least);
  return open === 0 ? room : MathUtils.lerp(room, Math.max(Math.min(OUTDOORS, WIDEST / aspect), least), open);
}

export class Lens {
  tall = ROOM;
  usual = ROOM;
  open = 0;
  bend = 0;
  over = 1;
  overOutdoors = 1;
  spare = false;
  seen = 1;
  private aspect = 0;
  private bendOutdoors = 0;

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

export class LensCamera extends PerspectiveCamera {
  readonly lens = new Lens();

  middle(to: Vector2): Vector2 {
    const { elements } = this.projectionMatrix;
    return to.set(-elements[8], -elements[9]);
  }

  toFlat<T extends Vector2 | Vector3>(place: T): T {
    const { tall, bend, over } = this.lens;
    return this.bring(place, (x) => flatOf(x * tall * this.aspect, bend) / over);
  }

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
