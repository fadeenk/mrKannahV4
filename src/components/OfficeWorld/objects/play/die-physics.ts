import { Quaternion, Vector3 } from "three";

/**
 * A die thrown on the shelf: a rigid cube with rounded corners that bounces, slides and turns until it lies flat.
 * A throw is computed in full before it shows, so one that would leave the shelf is never seen.
 */

const GRAVITY = 9.81;
const STEP = 1 / 480;
const HALF = 0.011;
/** Radius of the rounded corners. */
const ROUND = 0.0025;
const FRICTION = 0.32;
const RESTITUTION = 0.5;
/** Contacts slower than this do not bounce, m/s. */
const SETTLE_SPEED = 0.16;
/** Solid cube: moment of inertia over mass. */
const INERTIA = (2 / 3) * HALF * HALF;
const LONGEST = 2.2;
const STILL_SECONDS = 0.07;
const TRIES = 90;
/** Room between the edge of the free part and a die at rest. */
const MARGIN = 0.008;
/** About how long a throw is in the air or bouncing, s. */
const FLIGHT = 0.7;
/** Numbers per stored pose: position and rotation. */
const POSE = 7;

export const DIE_HALF = HALF;

export type DiePose = { position: Vector3; rotation: Quaternion };

/** A solid box that the die bounces off. */
export type Block = { centre: Vector3; half: Vector3; turn: Quaternion };

export type DieTable = {
  /** Height of the shelf that the die lies on. */
  floor: number;
  blocks: readonly Block[];
  /** The part of the shelf, seen from above, that the middle of the die may not leave. */
  keep: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** The spot that every throw drifts back to. */
  home: { x: number; z: number };
};

export type Throw = {
  seconds: number;
  /** Poses at a fixed step. */
  readonly track: Float32Array;
};

const CORNERS = [-1, 1].flatMap((x) =>
  [-1, 1].flatMap((y) => [-1, 1].map((z) => new Vector3(x, y, z).multiplyScalar(HALF - ROUND))),
);
const AXES = [new Vector3(1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1)];

const reach = new Vector3();
const corner = new Vector3();
const inBlock = new Vector3();
const nearest = new Vector3();
const normal = new Vector3();
const arm = new Vector3();
const slip = new Vector3();
const lever = new Vector3();
const axis = new Vector3();
const turn = new Quaternion();

type Body = DiePose & { velocity: Vector3; spin: Vector3 };

/** Pushes the die back out of one contact. */
function push(body: Body, depth: number): void {
  arm.copy(reach).addScaledVector(normal, -ROUND);
  slip.crossVectors(body.spin, arm).add(body.velocity);
  const into = slip.dot(normal);
  body.position.addScaledVector(normal, depth * 0.6);
  if (into >= 0) return;

  const bounce = -into > SETTLE_SPEED ? RESTITUTION : 0;
  lever.crossVectors(arm, normal);
  const hit = (-into * (1 + bounce)) / (1 + lever.lengthSq() / INERTIA);
  body.velocity.addScaledVector(normal, hit);
  body.spin.addScaledVector(lever, hit / INERTIA);

  slip.addScaledVector(normal, -into);
  const speed = slip.length();
  if (speed > 1e-6) {
    slip.divideScalar(speed);
    lever.crossVectors(arm, slip);
    const grip = Math.min(FRICTION * hit, speed / (1 + lever.lengthSq() / INERTIA));
    body.velocity.addScaledVector(slip, -grip);
    body.spin.addScaledVector(lever, -grip / INERTIA);
  }
}

/** Depth of the current corner in a block, with `normal` set to the way out; 0 when it is clear. */
function depthIn(block: Block): number {
  inBlock.subVectors(corner, block.centre).applyQuaternion(turn.copy(block.turn).invert());
  nearest.copy(inBlock).clamp(lever.copy(block.half).negate(), block.half);
  normal.subVectors(inBlock, nearest);
  const gap = normal.length();
  if (gap >= ROUND) return 0;
  if (gap > 1e-7) {
    normal.divideScalar(gap).applyQuaternion(block.turn);
    return ROUND - gap;
  }
  // The corner is inside: leave through the nearest side.
  const [x, y, z] = [block.half.x - Math.abs(inBlock.x), block.half.y - Math.abs(inBlock.y), block.half.z - Math.abs(inBlock.z)];
  const least = Math.min(x, y, z);
  normal.set(least === x ? Math.sign(inBlock.x) : 0, least === y ? Math.sign(inBlock.y) : 0, least === z ? Math.sign(inBlock.z) : 0);
  normal.normalize().applyQuaternion(block.turn);
  return ROUND + least;
}

function advance(body: Body, table: DieTable): void {
  body.velocity.y -= GRAVITY * STEP;
  body.position.addScaledVector(body.velocity, STEP);
  const rate = body.spin.length();
  if (rate > 1e-5) {
    turn.setFromAxisAngle(axis.copy(body.spin).divideScalar(rate), rate * STEP);
    body.rotation.premultiply(turn).normalize();
  }
  for (const at of CORNERS) {
    reach.copy(at).applyQuaternion(body.rotation);
    corner.copy(body.position).add(reach);
    const low = table.floor + ROUND - corner.y;
    if (low > 0) {
      normal.set(0, 1, 0);
      push(body, low);
    }
    for (const block of table.blocks) {
      const depth = depthIn(block);
      if (depth > 0) push(body, depth);
    }
  }
}

/** How flat the die lies: 1 when a face is level. */
function level({ rotation }: DiePose): number {
  return Math.max(...AXES.map((a) => Math.abs(axis.copy(a).applyQuaternion(rotation).y)));
}

/** Runs one throw to its end, or returns null when the die leaves the shelf or stops on an edge. */
function run(body: Body, table: DieTable): Throw | null {
  const { keep } = table;
  const within = (room: number): boolean => {
    const { x, z } = body.position;
    return x > keep.minX + room && x < keep.maxX - room && z > keep.minZ + room && z < keep.maxZ - room;
  };
  const track: number[] = [];
  let still = 0;
  const store = (): void => {
    track.push(...body.position.toArray(), ...body.rotation.toArray());
  };
  store();
  for (let time = STEP; time < LONGEST; time += STEP) {
    advance(body, table);
    store();
    if (!within(0)) return null;
    still = body.velocity.length() < 0.035 && body.spin.length() < 1.6 && level(body) > 0.9992 ? still + STEP : 0;
    if (still < STILL_SECONDS) continue;
    // Not at the very edge, or the next throw has nowhere to go.
    const lies = Math.abs(body.position.y - HALF - table.floor) < 0.0012 && within(MARGIN);
    return lies ? { seconds: time, track: new Float32Array(track) } : null;
  }
  return null;
}

/** A throw from where the die lies: up, with a spin, and down again on the free part of the shelf. Null: no way there. */
export function throwDie(from: DiePose, table: DieTable, random: () => number = Math.random): Throw | null {
  const between = (a: number, b: number): number => a + (b - a) * random();
  for (let i = 0; i <= TRIES; i++) {
    // Each try is a little calmer.
    const wild = 1 - i / TRIES;
    const heading = between(0, Math.PI * 2);
    const drift = between(0.02, 0.12) * wild;
    const around = between(0, Math.PI * 2);
    const body: Body = {
      position: from.position.clone(),
      rotation: from.rotation.clone(),
      velocity: new Vector3(
        Math.cos(heading) * drift + (table.home.x - from.position.x) / FLIGHT,
        between(1.72, 2.05),
        Math.sin(heading) * drift + (table.home.z - from.position.z) / FLIGHT,
      ),
      spin: new Vector3(Math.cos(around), between(-0.5, 0.5), Math.sin(around)).normalize().multiplyScalar(between(18, 30) * wild),
    };
    const thrown = run(body, table);
    if (thrown) return thrown;
  }
  return null;
}

const later = new Quaternion();

/** The pose of a throw at a moment; after its end, the last pose. */
export function poseAt({ track }: Throw, seconds: number, out: DiePose): void {
  const last = track.length / POSE - 1;
  const at = Math.min(Math.max(seconds / STEP, 0), last);
  const i = Math.min(Math.floor(at), last - 1);
  const share = at - i;
  const a = i * POSE;
  const b = a + POSE;
  out.position.set(
    track[a] + (track[b] - track[a]) * share,
    track[a + 1] + (track[b + 1] - track[a + 1]) * share,
    track[a + 2] + (track[b + 2] - track[a + 2]) * share,
  );
  out.rotation.fromArray(track, a + 3).slerp(later.fromArray(track, b + 3), share);
}

/** Turns a die that lies almost level the last fraction of a degree, so that its face is exactly level. */
export function levelled(rotation: Quaternion): Quaternion {
  const up = new Vector3();
  let best = 0;
  for (const a of AXES) {
    axis.copy(a).applyQuaternion(rotation);
    if (Math.abs(axis.y) > Math.abs(best)) {
      best = axis.y;
      up.copy(axis).multiplyScalar(Math.sign(axis.y));
    }
  }
  return new Quaternion().setFromUnitVectors(up, AXES[1]).multiply(rotation);
}
