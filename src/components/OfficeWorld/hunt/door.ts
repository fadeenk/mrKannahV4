import { Quaternion, Vector3 } from "three";
import { Cell } from "../objects/play/cell.ts";
import { createBall, updateBall, wake } from "../sim/ball.ts";
import type { Solid } from "../sim/collider.ts";
import { ORB_RADIUS } from "./places.ts";

/** The tiny door at the foot of the balcony wall. design/office/next/parts/balcony_props.py builds it. */
export const DOOR = {
  /** Its id among the objects that the visitor can use. */
  id: "tiny_door",
  x: 2.664,
  /** Top of its sill. */
  sill: -0.012,
} as const;

/**
 * The ball that somebody behind that door keeps. It comes out rolling, or it lies on the deck when nobody has answered
 * the knock. The hunt writes it.
 */
export const doorBall = new Cell<"inside" | "rolls" | "lies">("inside");

/** The ball starts behind the face of the house, and rolls freely from the edge of the sill on. Metres. */
const INSIDE = 0.16;
const EDGE = 0.246;
/**
 * Its first speed, m/s, and how far it leaves the straight line, metres to the side for each metre. A faster ball
 * rests too far from the door for the visitor who knocked to find it.
 */
const SPEED = 0.64;
const ASIDE = -0.15;
const FRAME = 1 / 60;
/** The longest roll, seconds. */
const LONGEST = 8;
/** A ball that came less far than this met something in its way, metres. */
const CLEAR = 0.3;
/** Numbers for each frame: position and rotation. */
const ROW = 7;

const p = new Vector3();
const q = new Quaternion();

/** The way of the ball out of the door, rolled once over what stands there. */
export class Roll {
  readonly seconds: number;
  /** Where it comes to rest. */
  readonly end = new Vector3();
  private readonly rows: readonly number[];

  constructor(rows: readonly number[]) {
    this.rows = rows;
    this.seconds = (rows.length / ROW - 1) * FRAME;
    this.at(this.seconds, this.end, new Quaternion());
  }

  at(seconds: number, position: Vector3, rotation: Quaternion): void {
    const last = this.rows.length / ROW - 1;
    const f = Math.min(Math.max(seconds / FRAME, 0), last);
    const from = Math.min(Math.floor(f), last - 1);
    const [i, next] = [from * ROW, (from + 1) * ROW];
    position.fromArray(this.rows, i).lerp(p.fromArray(this.rows, next), f - from);
    rotation.fromArray(this.rows, i + 3).slerp(q.fromArray(this.rows, next + 3), f - from);
  }
}

/** Rolls the ball out over the sill. Gives null when something stands in its way. */
export function rollOut(solids: readonly Solid[]): Roll | null {
  const rows: number[] = [];
  const edge = new Vector3(DOOR.x, DOOR.sill + ORB_RADIUS, EDGE);
  const ball = createBall(edge, ORB_RADIUS);
  ball.velocity.set(ASIDE, 0, 1).setLength(SPEED);
  // It rolls and does not slide: the axis lies across the way.
  ball.spin.set(1, 0, -ASIDE).setLength(SPEED / ORB_RADIUS);

  // Nothing stops it in the doorway, so that stretch needs no physics.
  const turning = ball.spin.length();
  const axis = ball.spin.clone().divideScalar(turning);
  for (let i = -Math.round((EDGE - INSIDE) / (ball.velocity.z * FRAME)); i < 0; i++) {
    p.copy(edge).addScaledVector(ball.velocity, i * FRAME);
    rows.push(...p.toArray(), ...q.setFromAxisAngle(axis, turning * i * FRAME).toArray());
  }
  wake(ball);
  for (let t = 0; t < LONGEST && !ball.resting; t += FRAME) {
    rows.push(...ball.position.toArray(), ...ball.rotation.toArray());
    updateBall(ball, FRAME, solids);
  }
  const free = ball.resting && ball.position.distanceTo(edge) > CLEAR && Math.abs(ball.position.y - edge.y) < ORB_RADIUS;
  return free ? new Roll(rows) : null;
}
