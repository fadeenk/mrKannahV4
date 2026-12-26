import { CatmullRomCurve3, MathUtils, Vector3, Vector4 } from "three";
import { CALL_PLACE } from "../hunt/call.ts";

export const SPINE_POINTS = 84;
export const SPINE_STEP = 1.75;
export const BODY_LENGTH = 112;
export const HEAD_LENGTH = 10.5;
const NECK_LENGTH = 27;

const [STREET_X, STREET_Y, STREET_Z] = CALL_PLACE;

const WAY: readonly (readonly [number, number, number, number])[] = [
  [STREET_X - 2, STREET_Y - 190, STREET_Z, 19],
  [STREET_X - 2, STREET_Y - 110, STREET_Z, 19],
  [STREET_X - 1, STREET_Y - 40, STREET_Z, 18],
  [STREET_X, STREET_Y, STREET_Z - 1, 15],
  [-7, STREET_Y + 10, 57, 13],
  [-1, -3, 50, 11],
  [3, 15, 48, 12],
  [-14, 30, 58, 15],
  [-44, 37, 84, 18],
  [-60, 39, 118, 19],
  [-40, 43, 150, 19],
  [2, 46, 140, 18],
  [44, 48, 128, 20],
  [78, 54, 144, 24],
  [104, 66, 166, 26],
  [119, 71, 192, 25],
  [106, 73, 213, 24],
  [80, 72, 214, 25],
  [40, 68, 214, 26],
  [-10, 61, 214, 26],
  [-52, 52, 202, 25],
  [-80, 41, 158, 23],
  [-68, 29, 106, 20],
  [-46, 18, 60, 16],
  [-22, 9.5, 32, 11],
  [2, 7.5, 19, 9],
  [27, 12, 23, 11],
  [51, 22, 47, 15],
  [58, 30, 84, 17],
  [44, 33, 126, 16],
  [12, 32, 160, 13],
  [-24, 31, 166, 10],
  [-48, 30, 156, 10],
  [-58, 29, 132, 10],
  [-48, 28, 108, 10],
  [-24, 28, 98, 9],
  [0, 29, 108, 9],
  [10, 31, 132, 9],
  [0, 34, 156, 9],
  [-24, 37, 166, 9],
  [-48, 39, 156, 9],
  [-58, 41, 132, 9],
  [-48, 42, 108, 9],
  [-24, 43, 98, 9],
  [0, 44, 108, 9],
  [10, 45, 132, 9],
];

const AT_STREET = 3;
const AT_CIRCLES = 30;
const AT_REST = 12;

const GRAIN = 0.5;
const GRAVITY_BANK = 26;

export class Way {
  readonly length: number;
  readonly street: number;
  readonly circles: number;
  readonly rest: number;
  private readonly at: Float32Array;
  private readonly up: Float32Array;
  private readonly speeds: Float32Array;
  private readonly count: number;

  constructor() {
    const curve = new CatmullRomCurve3(WAY.map(([x, y, z]) => new Vector3(x, y, z)), false, "centripetal");
    curve.arcLengthDivisions = 2400;
    const lengths = curve.getLengths();
    this.length = lengths[lengths.length - 1];
    const distanceOf = (index: number): number => lengths[Math.round((index / (WAY.length - 1)) * (lengths.length - 1))];
    this.street = distanceOf(AT_STREET);
    this.circles = distanceOf(AT_CIRCLES);
    this.rest = distanceOf(AT_REST);
    this.count = Math.floor(this.length / GRAIN) + 1;
    this.at = new Float32Array(this.count * 3);
    this.up = new Float32Array(this.count * 3);
    this.speeds = new Float32Array(this.count);

    const p = new Vector3();
    const before = new Vector3();
    const tangent = new Vector3();
    const last = new Vector3();
    const up = new Vector3(0, 0, -1);
    const lift = new Vector3();
    const stops = WAY.map((_, i) => distanceOf(i));
    let stop = 0;
    for (let i = 0; i < this.count; i++) {
      const s = i * GRAIN;
      curve.getPointAt(Math.min(1, s / this.length), p).toArray(this.at, i * 3);
      while (stop < WAY.length - 2 && stops[stop + 1] < s) stop++;
      const t = (s - stops[stop]) / (stops[stop + 1] - stops[stop]);
      this.speeds[i] = MathUtils.lerp(WAY[stop][3], WAY[stop + 1][3], MathUtils.smoothstep(t, 0, 1));
      tangent.subVectors(p, before).normalize();
      if (i > 1) {
        lift.set(0, 1, 0).addScaledVector(last.subVectors(tangent, last).divideScalar(GRAIN), GRAVITY_BANK);
        lift.addScaledVector(tangent, -lift.dot(tangent));
        up.addScaledVector(tangent, -up.dot(tangent)).addScaledVector(lift, 0.045 * GRAIN).normalize();
      }
      up.toArray(this.up, i * 3);
      last.copy(tangent);
      before.copy(p);
    }
  }

  private read(from: Float32Array, distance: number, out: Vector3): Vector3 {
    const f = MathUtils.clamp(distance / GRAIN, 0, this.count - 1.001);
    const i = Math.floor(f);
    const t = f - i;
    const [a, b] = [i * 3, i * 3 + 3];
    return out.set(
      from[a] + (from[b] - from[a]) * t,
      from[a + 1] + (from[b + 1] - from[a + 1]) * t,
      from[a + 2] + (from[b + 2] - from[a + 2]) * t,
    );
  }

  point(distance: number, out: Vector3): Vector3 {
    return this.read(this.at, distance, out);
  }

  upAt(distance: number, out: Vector3): Vector3 {
    return this.read(this.up, distance, out).normalize();
  }

  speedAt(distance: number): number {
    return this.speeds[MathUtils.clamp(Math.round(distance / GRAIN), 0, this.count - 1)];
  }
}

const a = new Vector3();
const b = new Vector3();
const up = new Vector3();
const side = new Vector3();
const ahead = new Vector3();
const onward = new Vector3();
const gaze = new Vector3();
const joint = new Vector3();
const slack = new Vector3();

export class Spine {
  readonly points = Array.from({ length: SPINE_POINTS }, () => new Vector4());
  readonly ups = Array.from({ length: SPINE_POINTS }, () => new Vector4(0, 1, 0, 0));
  readonly head = new Vector3();
  private readonly spots = Array.from({ length: SPINE_POINTS }, () => new Vector3());
  private readonly way: Way;
  private attention = 0;

  constructor(way: Way) {
    this.way = way;
  }

  private body(distance: number, swim: number, out: Vector3): Vector3 {
    const { way } = this;
    way.point(distance, out);
    way.upAt(distance, up);
    way.point(distance + 1, onward);
    side.subVectors(onward, out).normalize().cross(up);
    const room = MathUtils.smoothstep(out.y, -30, 34) * 0.75 + 0.25;
    const roll = distance * 0.165 + swim * 0.9;
    return out
      .addScaledVector(side, Math.sin(roll) * 3.1 * room)
      .addScaledVector(up, Math.sin(roll * 0.71 + 1.1) * 1.7 * room);
  }

  update(at: number, swim: number, eye: Vector3, dt: number): void {
    const { spots, points, ups, way } = this;
    this.body(at - HEAD_LENGTH, swim, a);
    this.body(at, swim, b);
    ahead.subVectors(b, a).normalize();

    gaze.subVectors(eye, b);
    const distance = gaze.length();
    gaze.divideScalar(distance);
    const wanted = (1 - MathUtils.smoothstep(distance, 26, 74)) * MathUtils.smoothstep(ahead.dot(gaze), -0.55, 0.25) * 0.46;
    this.attention = dt > 0 ? MathUtils.damp(this.attention, wanted, 1.6, dt) : wanted;
    ahead.lerp(gaze, this.attention).normalize();

    joint.copy(a);
    for (let i = 0; i < SPINE_POINTS; i++) {
      const back = i * SPINE_STEP;
      const spot = spots[i];
      if (back <= HEAD_LENGTH) {
        spot.copy(joint).addScaledVector(ahead, HEAD_LENGTH - back);
      } else {
        this.body(at - back, swim, spot);
        const t = (back - HEAD_LENGTH) / NECK_LENGTH;
        if (t < 1) {
          slack.copy(joint).addScaledVector(ahead, HEAD_LENGTH - back);
          spot.lerp(slack, (1 - t) ** 3 * (1 + 2 * t) * (1 - t * 0.6));
        }
      }
    }
    for (let i = 0; i < SPINE_POINTS; i++) {
      const spot = spots[i];
      points[i].set(spot.x, spot.y, spot.z, 0);
      way.upAt(at - i * SPINE_STEP, up);
      const next = spots[Math.min(SPINE_POINTS - 1, i + 1)];
      const prior = spots[Math.max(0, i - 1)];
      side.subVectors(prior, next).normalize();
      up.addScaledVector(side, -up.dot(side)).normalize();
      ups[i].set(up.x, up.y, up.z, 0);
    }
    this.head.copy(joint).addScaledVector(ahead, HEAD_LENGTH * 0.5);
  }
}
