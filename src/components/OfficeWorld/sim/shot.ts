import { MathUtils, Vector3 } from "three";
import { confine } from "./airspace.ts";
import { createBall, GRAVITY, kick, updateBall, wake, type Ball, type KickKind } from "./ball.ts";
import { DRONE_RADIUS } from "./drone.ts";
import { aimFrom, crossedGoal } from "./goal.ts";
import type { Solids } from "./solids.ts";

/**
 * How the visitor's kicks find their way: at the goal from the open floor, and into the open from a corner. Each kick
 * is tried on a copy of the ball first, and the first way that frees the ball wins. In the open that is the way asked.
 * From the balcony a kick throws the ball back in through the window.
 */

/** The drone waits at one of these distances from the ball, and looks down so that it does not hide the ball. */
const KICK_FROM = { back: [0.66, 0.5], height: 0.5, pitch: -0.6 };
/** The camera is then so far behind the drone and above it (scene/follow-camera.ts), with this much air around it. */
const CAMERA = { back: 0.3, up: 0.33, room: 0.05 };
/** Turns away from the line of the shot, for when something stands in the drone's place. */
const TURNS = [0, 0.4, -0.4, 0.85, -0.85, 1.4, -1.4, 2, -2, 2.6, -2.6, Math.PI];
/** A drone that stands less than this beside the line of the shot shoots straight, radians. */
const LINED_UP = 0.6;
/** How far a kick from a corner may turn away from the line it was given. The last ones pull the ball out. */
const BENDS = [0, 0.3, -0.3, 0.6, -0.6, Math.PI, Math.PI - 0.6, Math.PI + 0.6];

const KINDS: readonly KickKind[] = ["gentle", "full", "lob"];

/** A trial looks this far ahead, seconds, in frames of the longest time the ball takes at once, and in rough steps. */
const TRIAL = 1.6;
const TRIAL_FRAME = 0.05;
const ROUGH = 1 / 120;
/** So many frames may the trials of one kick take together: then the best way so far counts. */
const MOST_FRAMES = 260;
/** A trial that is this slow after so many seconds comes to nothing more, m/s. */
const SPENT = { after: 0.4, speed: 0.25 };
/** In the open: nothing solid this close, metres, on so many of eight sides of a ball on the floor. */
const OPEN_ROOM = 0.4;
const OPEN_SIDES = 6;
const ON_FLOOR = 0.14;
/** A ball that fell so far from a table top is free of it, metres. */
const DOWN = 0.15;

/** The middle of the open window for a ball, a little outside: AIRSPACE in src/data/office-world.ts. */
const WINDOW = new Vector3(1.515, 1.16, 0.08);
/** Two arcs through it: as low as it can be, and steeper for a ball close under the sill. */
const PEAKS = [WINDOW.y, WINDOW.y + 0.16];
/** This far behind the glass the ball is in the room, metres. */
const INDOORS = -0.15;
/** On the balcony before the window, where a throw always works. */
const BEFORE_WINDOW = new Vector3(1.6, 0.11, 0.85);
/** A ball this close to it and this slow stays about there, metres and m/s. */
const NEAR_IT = 0.35;
const SLOW = 0.9;

const aim = new Vector3();
const from = new Vector3();
const side = new Vector3();
const trial = createBall(new Vector3(), 0);

/** The way of the shot: a heading in the plane, 0 toward +Z. */
export function shotWay({ position, radius }: Ball): number {
  if (position.z > 0) aim.copy(BEFORE_WINDOW);
  else aimFrom(position, radius, aim);
  return Math.atan2(aim.x - position.x, aim.z - position.z);
}

function kickAlong(ball: Ball, way: number, kind: KickKind): void {
  kick(ball, from.set(ball.position.x - Math.sin(way), 0, ball.position.z - Math.cos(way)), kind);
}

/** Whether a ball lies free on the floor, so that the visitor gets at it from most sides. */
export function inTheOpen({ position }: Ball, solids: Solids): boolean {
  if (position.y > ON_FLOOR || position.y < 0) return false;
  let free = 0;
  for (let i = 0; i < 8; i++) {
    side.set(Math.sin((i / 4) * Math.PI), 0, Math.cos((i / 4) * Math.PI));
    if (solids.cast(position, side, OPEN_ROOM) >= OPEN_ROOM) free++;
  }
  return free >= OPEN_SIDES;
}

function startTrial(ball: Ball): void {
  trial.radius = ball.radius;
  trial.position.copy(ball.position);
  trial.spin.copy(ball.spin);
  trial.accumulated = 0;
}

/** Throws a ball on the balcony back through the window, when that works from where it lies. */
function throwIn(ball: Ball, solids: Solids): boolean {
  for (const peak of PEAKS) {
    const up = Math.sqrt(2 * GRAVITY * Math.max(peak - ball.position.y, 0.05));
    startTrial(ball);
    wake(trial);
    trial.velocity
      .subVectors(WINDOW, ball.position)
      .multiplyScalar(GRAVITY / up)
      .setY(up);
    from.copy(trial.velocity);
    for (let t = 0; t < TRIAL && !trial.resting; t += TRIAL_FRAME) {
      updateBall(trial, TRIAL_FRAME, solids.forBall);
      if (trial.position.z > INDOORS) continue;
      wake(ball);
      ball.velocity.copy(from);
      return true;
    }
  }
  return false;
}

/** Whether a kick did its work: a goal, in the open, down from something high, or on the balcony before the window. */
function freed(ball: Ball, start: Vector3, solids: Solids): boolean {
  const { position, radius } = ball;
  if (start.z > 0) return position.distanceTo(BEFORE_WINDOW) < NEAR_IT && ball.velocity.length() < SLOW;
  if (start.y > ON_FLOOR && position.y < Math.max(ON_FLOOR, start.y - DOWN)) return true;
  return crossedGoal(position, radius) || inTheOpen(ball, solids);
}

type Kick = { way: number; kind: KickKind };

/** The first kick that frees the ball, or the one that moves it furthest. One too weak for its corner grows stronger. */
function firstToFree(ball: Ball, ways: readonly number[], gentle: boolean, solids: Solids): Kick {
  const best: Kick = { way: ways[0], kind: gentle ? "gentle" : "full" };
  let most = -Infinity;
  let frames = MOST_FRAMES;
  for (const kind of gentle ? KINDS : KINDS.slice(1))
    for (const way of ways) {
      startTrial(ball);
      kickAlong(trial, way, kind);
      let works = false;
      for (let t = 0; t < TRIAL && !trial.resting && !works; t += TRIAL_FRAME) {
        if (frames-- === 0) return best;
        updateBall(trial, TRIAL_FRAME, solids.forBall, ROUGH);
        works = freed(trial, ball.position, solids);
        if (t > SPENT.after && trial.velocity.length() < SPENT.speed) break;
      }
      if (works) return { way, kind };
      const moved =
        ball.position.z > 0 ? -trial.position.distanceTo(BEFORE_WINDOW) : trial.position.distanceTo(ball.position);
      if (moved <= most) continue;
      most = moved;
      best.way = way;
      best.kind = kind;
    }
  return best;
}

type Place = { way: number; at: Vector3; seen: boolean };

/** A place for the drone behind a ball that goes `way`, if there is one, and whether the camera has room there too. */
function placeBehind({ position, radius }: Ball, way: number, solids: Solids): Place | undefined {
  const back = side.set(-Math.sin(way), 0, -Math.cos(way)).clone();
  let found: Place | undefined;
  for (const far of KICK_FROM.back) {
    const at = back.clone().multiplyScalar(far).add(position).setY(KICK_FROM.height);
    if (confine(aim.copy(at)) || solids.forDrone.some((solid) => solid.resolve(aim, DRONE_RADIUS + 0.03))) continue;
    const toBall = from.subVectors(position, at);
    const most = toBall.length() - radius;
    if (solids.cast(at, toBall.normalize(), most) < most - 0.02) continue;
    const camera = aim.copy(at).addScaledVector(back, CAMERA.back);
    camera.y += CAMERA.up;
    const seen =
      !solids.forDrone.some((solid) => solid.resolve(camera, CAMERA.room)) &&
      [1, -1].every((hand) => {
        // To both sides of the drone and below it: the edge of a table must not fill the picture.
        const to = from.set(at.x + back.z * hand * 0.2, at.y - 0.15, at.z - back.x * hand * 0.2).sub(camera);
        const long = to.length();
        return solids.cast(camera, to.divideScalar(long), long) >= long;
      });
    if (seen) return { way, at, seen };
    found ??= { way, at, seen };
  }
  return found;
}

/** Where the drone waits: in free air behind the ball as seen from where the ball goes, or as near to that as works. */
export function kickView(
  ball: Ball,
  gentle: boolean,
  solids: Solids,
): { at: [number, number, number]; yaw: number; pitch: number } | undefined {
  const straight = shotWay(ball);
  const places = TURNS.map((turn) => placeBehind(ball, straight + turn, solids)).filter((place) => place !== undefined);
  if (places.length === 0) return undefined;
  places.sort((a, b) => Number(b.seen) - Number(a.seen));
  const { way } = firstToFree(
    ball,
    places.map((place) => place.way),
    gentle,
    solids,
  );
  const { at } = places.find((place) => place.way === way) as Place;
  return { at: at.toArray(), yaw: way + Math.PI, pitch: KICK_FROM.pitch };
}

const awayFrom = ({ position }: Ball, eye: Vector3): number => Math.atan2(position.x - eye.x, position.z - eye.z);

/** On the balcony every kick brings the ball home: in through the window, or first to the floor before it. */
function kickedHome(ball: Ball, solids: Solids): boolean {
  if (ball.position.z <= 0) return false;
  if (throwIn(ball, solids)) return true;
  const straight = shotWay(ball);
  const { way, kind } = firstToFree(
    ball,
    BENDS.map((bend) => straight + bend),
    true,
    solids,
  );
  kickAlong(ball, way, kind);
  return true;
}

/** The drone's kick, away from the drone. From about behind the ball it takes the way of the shot. */
export function kickFrom(ball: Ball, drone: Vector3, gentle: boolean, solids: Solids): void {
  if (kickedHome(ball, solids)) return;
  const away = awayFrom(ball, drone);
  const straight = shotWay(ball);
  const off = MathUtils.euclideanModulo(straight - away + Math.PI, Math.PI * 2) - Math.PI;
  const ways = BENDS.map((bend) => away + bend);
  if (Math.abs(off) < LINED_UP) ways.unshift(straight);
  const best = firstToFree(ball, ways, gentle, solids);
  kickAlong(ball, best.way, best.kind);
}

/** A click or tap: away from the visitor's eye. */
export function kickClicked(ball: Ball, eye: Vector3, solids: Solids): void {
  if (kickedHome(ball, solids)) return;
  const away = awayFrom(ball, eye);
  const { way, kind } = firstToFree(
    ball,
    BENDS.map((bend) => away + bend),
    false,
    solids,
  );
  kickAlong(ball, way, kind);
}
