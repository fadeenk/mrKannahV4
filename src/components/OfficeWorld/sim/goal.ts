import { BufferGeometry, Float32BufferAttribute, MathUtils, type Vector3 } from "three";
import { TABLE_TOPS } from "../../../data/office-world.ts";

/**
 * The goal with its back to the window wall, halfway between the low shelf and the On Air corner's riser, in
 * three.js metres. design/office/next/world.py GOAL models its bars.
 */
export const GOAL = {
  /** The goal line. The mouth looks toward -Z, into the room, and the net lies behind it toward the wall. */
  mouthZ: -0.406,
  /** Where the net meets the floor, in front of the skirting board. */
  backZ: -0.036,
  x: 2.68,
  width: 0.84,
  height: 0.455,
  /** The posts and the crossbar. */
  bar: 0.011,
} as const;

/**
 * Side outline of the net from the crossbar to the wall and down to the floor, as (z, y). The top rises to the wall:
 * a ball that lands on it rolls back into the room. The back hangs loose, so that a shot can push it to the wall.
 */
export const NET_PROFILE: readonly (readonly [number, number])[] = [
  [GOAL.mouthZ, GOAL.height + GOAL.bar],
  [-0.018, 0.507],
  [-0.041, 0.34],
  [-0.047, 0.18],
  [GOAL.backZ, 0.004],
];

const SIDES = [GOAL.x - GOAL.width / 2, GOAL.x + GOAL.width / 2] as const;
/** The goal of a visit that starts the party, brings the trophy and opens the soccer skin. */
export const PARTY_AT = 5;
/** The net swings when the ball is this close to it, metres. */
const BRUSH = 0.03;

function topOfNet(z: number): number {
  const [[z0, y0], [z1, y1]] = NET_PROFILE;
  return MathUtils.mapLinear(MathUtils.clamp(z, z0, z1), z0, z1, y0, y1);
}

/** True when the whole ball is past the line, between the posts and under the bar. */
export function crossedGoal(ball: Vector3, radius: number): boolean {
  return (
    ball.z > GOAL.mouthZ + radius &&
    ball.z < 0 &&
    Math.abs(ball.x - GOAL.x) < GOAL.width / 2 &&
    ball.y < topOfNet(ball.z)
  );
}

/** True when a ball that crossed the line is back in front of it as a whole. */
export function leftGoal(ball: Vector3, radius: number): boolean {
  return ball.z < GOAL.mouthZ - radius;
}

/** True when a ball touches the net, from inside or from outside. */
export function touchesNet(ball: Vector3, radius: number): boolean {
  const reach = radius + BRUSH;
  const aside = Math.abs(ball.x - GOAL.x) - GOAL.width / 2;
  const above = ball.y - topOfNet(ball.z);
  if (ball.z < GOAL.mouthZ || aside > reach || above > reach) return false;
  return aside > -reach || above > -reach || ball.z > NET_PROFILE[3][0] - reach;
}

/** Room that a shot keeps from the posts, and the least angle between them that is worth a shot, radians. */
const MARGIN = 0.01;
const NARROWEST = 0.05;
/** In the open in front of the goal: where a ball goes that sees too little of the mouth. */
const SPOT = { x: GOAL.x, z: -1.35 } as const;

/** Where a ball goes best from here: through the middle of what it sees of the mouth, or to the open floor before it. */
export function aimFrom(ball: Vector3, radius: number, out: Vector3): Vector3 {
  const ahead = GOAL.mouthZ - ball.z;
  if (ahead > radius) {
    // The way past the edge of each post, seen from the ball.
    const past = (post: number, inward: number): number => {
      const far = Math.hypot(post - ball.x, ahead);
      return Math.atan2(post - ball.x, ahead) + inward * Math.asin(Math.min(1, (radius + GOAL.bar + MARGIN) / far));
    };
    const from = past(SIDES[0], 1);
    const to = past(SIDES[1], -1);
    if (to - from > NARROWEST) return out.set(ball.x + Math.tan((from + to) / 2) * ahead, radius, GOAL.mouthZ);
  }
  return out.set(SPOT.x, radius, SPOT.z);
}

/** Speed that carries a ball from the net back to the rug, m/s. */
const RETURN_SPEED = 1.45;
/** On its way out the ball passes this line in front of the mouth this far inside the posts, metres. */
const GATE = { z: GOAL.mouthZ - 0.13, inside: 0.2 } as const;

/** The push that rolls a ball out of the net towards `home`, between the posts. */
export function wayOut(ball: Vector3, home: Vector3, out: Vector3): Vector3 {
  const share = (GATE.z - ball.z) / (home.z - ball.z);
  const through = MathUtils.clamp(
    ball.x + (home.x - ball.x) * share,
    Math.min(ball.x, SIDES[0] + GATE.inside),
    Math.max(ball.x, SIDES[1] - GATE.inside),
  );
  return out.set(through - ball.x, 0, GATE.z - ball.z).setLength(RETURN_SPEED);
}

/** A sheet that only the ball meets: x from, x to, and its side outline as (z, y), metres. */
export type Slope = readonly [number, number, readonly (readonly [number, number])[]];

export function slopeTriangles([x0, x1, outline]: Slope): number[] {
  return outline.slice(1).flatMap(([zb, yb], i) => {
    const [za, ya] = outline[i];
    return [x0, ya, za, x0, yb, zb, x1, yb, zb, x0, ya, za, x1, yb, zb, x1, ya, za];
  });
}

/** The edge of the riser beside the goal: X0 in design/office/next/parts/back_stage.py. */
const STAGE_X = 3.28;
const SHELF_X = TABLE_TOPS[1].x1;
/**
 * The gaps on both sides are narrower than the ball, which would lie on their edges for good. These slopes, just
 * under the place where it would lie, roll it into the room: x from, x to, and the outline as (z, y). They stay out
 * of the way of a ball on the floor in front.
 */
const GAPS: readonly Slope[] = [
  [
    SHELF_X,
    SIDES[0],
    [
      [0, 0.486],
      [-0.395, 0.444],
    ],
  ],
  [
    SIDES[1],
    STAGE_X,
    [
      [0, 0.17],
      [-0.36, 0.125],
      [-0.41, 0],
    ],
  ],
];

/** The net and the gaps beside it as solid sheets for the ball; their collider gets almost no bounce. */
export function netSheets(): BufferGeometry {
  const p = [[...SIDES, NET_PROFILE] as const, ...GAPS].flatMap(slopeTriangles);
  for (const x of SIDES)
    for (let i = 0; i + 1 < NET_PROFILE.length; i++) {
      const [za, ya] = NET_PROFILE[i];
      const [zb, yb] = NET_PROFILE[i + 1];
      p.push(x, 0, GOAL.mouthZ, x, ya, za, x, yb, zb);
    }
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(p, 3));
  return g;
}
