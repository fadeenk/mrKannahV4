import { CatmullRomCurve3, MathUtils, Vector3, Vector4 } from "three";
import { CALL_PLACE } from "../hunt/call.ts";

/**
 * Where the dragon flies, and the line of its body. The body follows the way that the head took: every point of
 * it is the same curve, some metres back. Metres and seconds, in world space.
 */

/** Points along the body that the graphics card gets, and the distance between them. */
export const SPINE_POINTS = 84;
export const SPINE_STEP = 1.75;
/** From the snout to the end of the tail. The last points carry the plume that trails behind it. */
export const BODY_LENGTH = 112;
/** The head is stiff: this much of the spine is one straight line. */
export const HEAD_LENGTH = 10.5;
/** The neck bends over this length from the way the head looks to the way the body flies. */
const NECK_LENGTH = 27;

const [STREET_X, STREET_Y, STREET_Z] = CALL_PLACE;

/**
 * x, y, z and speed. +Z leads away from the house and +X is the visitor's left. flight-check.mjs compares the way
 * with the houses: run it again when the city changes.
 */
const WAY: readonly (readonly [number, number, number, number])[] = [
  // Under the street, room for the whole body to wait.
  [STREET_X - 2, STREET_Y - 190, STREET_Z, 19],
  [STREET_X - 2, STREET_Y - 110, STREET_Z, 19],
  [STREET_X - 1, STREET_Y - 40, STREET_Z, 18],
  // Up out of the boulevard, toward the house.
  [STREET_X, STREET_Y, STREET_Z - 1, 15],
  [-7, STREET_Y + 10, 57, 13],
  [-1, -3, 50, 11],
  [3, 15, 48, 12],
  // Over the near roofs to the right, and across the whole sky to the left, behind the tower with the mast.
  [-14, 30, 58, 15],
  [-44, 37, 84, 18],
  [-60, 39, 118, 19],
  [-40, 43, 150, 19],
  [2, 46, 140, 18],
  [44, 48, 128, 20],
  [78, 54, 144, 24],
  // Around a roof, and along the street in front of the tall towers.
  [104, 66, 166, 26],
  [119, 71, 192, 25],
  [106, 73, 213, 24],
  [80, 72, 214, 25],
  [40, 68, 214, 26],
  [-10, 61, 214, 26],
  [-52, 52, 202, 25],
  // Down toward the house, and past it once.
  [-80, 41, 158, 23],
  [-68, 29, 106, 20],
  [-46, 18, 60, 16],
  [-22, 9.5, 32, 11],
  [2, 7.5, 19, 9],
  [27, 12, 23, 11],
  [51, 22, 47, 15],
  [58, 30, 84, 17],
  [44, 33, 126, 16],
  // Slow circles around the tower with the mast.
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

/** Index in WAY where the head breaks the street, and where the slow circles start. */
const AT_STREET = 3;
const AT_CIRCLES = 30;
/** Index where the body lies across the sky: visitors who asked for less motion see it here. */
const AT_REST = 12;

/** Distance between the entries of the table of the way. */
const GRAIN = 0.5;
const GRAVITY_BANK = 26;

/** Position, up direction and speed along the way, by distance. */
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
        // Level where it flies level, carried along where it climbs, and leaning into the turns like a bird.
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

/** The line of the body, from the snout back. The graphics card bends every part of the dragon along it. */
export class Spine {
  readonly points = Array.from({ length: SPINE_POINTS }, () => new Vector4());
  readonly ups = Array.from({ length: SPINE_POINTS }, () => new Vector4(0, 1, 0, 0));
  /** Middle of the head, world space. */
  readonly head = new Vector3();
  private readonly spots = Array.from({ length: SPINE_POINTS }, () => new Vector3());
  private readonly way: Way;
  private attention = 0;

  constructor(way: Way) {
    this.way = way;
  }

  /** The way, swinging from side to side. The swing drifts back along the body, slower than the body moves on. */
  private body(distance: number, swim: number, out: Vector3): Vector3 {
    const { way } = this;
    way.point(distance, out);
    way.upAt(distance, up);
    way.point(distance + 1, onward);
    side.subVectors(onward, out).normalize().cross(up);
    // Straight and tight in the street and past the house, wide in the open sky.
    const room = MathUtils.smoothstep(out.y, -30, 34) * 0.75 + 0.25;
    const roll = distance * 0.165 + swim * 0.9;
    return out
      .addScaledVector(side, Math.sin(roll) * 3.1 * room)
      .addScaledVector(up, Math.sin(roll * 0.71 + 1.1) * 1.7 * room);
  }

  /** `at` is how far the snout has flown along the way, `eye` is what the dragon may look at. */
  update(at: number, swim: number, eye: Vector3, dt: number): void {
    const { spots, points, ups, way } = this;
    this.body(at - HEAD_LENGTH, swim, a);
    this.body(at, swim, b);
    ahead.subVectors(b, a).normalize();

    // It turns its head to the visitor when it comes near and has the visitor in front of it.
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
        // The neck leaves the head along the head's own line, then finds the way of the body again.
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
