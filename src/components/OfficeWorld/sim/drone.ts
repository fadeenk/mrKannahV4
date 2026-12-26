import { MathUtils, Vector3 } from "three";
import { askAtEdge, slowAtEdge } from "./airspace.ts";
import { wake, type Ball } from "./ball.ts";
import type { Solid } from "./collider.ts";

/** Flight model: the drone chases the speed the pilot asks for, and leans the way a real one must to get it. */

/** Top speeds, m/s. */
export const CRUISE = 1.05;
export const BOOST = 2.7;
export const CLIMB = 0.8;
/** Times the climb with boost. */
export const BOOST_CLIMB = 1.6;
/** How fast it reaches the asked speed, 1/s. */
export const RESPONSE = 3.4;
export const BOOST_RESPONSE = 5.5;
/** What a full charge does to the boost: times its top speed and its climb, and times how fast the drone answers. */
export const CHARGED = { speed: 1.45, climb: 1.3, response: 1.5 } as const;
/** What the push over the balcony's rail adds at its strongest (rail-push.ts): shares of the top speed and of the answer, and how much of both a full charge leaves. */
const PUSHED = { speed: 0.35, response: 1.6, charged: 0.3 } as const;
/** In the open the drone picks up speed faster too, but less so than its top speed grows, so that the start is no jolt. */
const CALMER = 0.35;
/** Longest move per step as a share of the body radius, so it cannot jump through a wall. */
const MAX_TRAVEL = 0.4;
const MAX_LEAN = MathUtils.degToRad(26);
const GRAVITY = 9.81;
const PITCH_LIMIT = MathUtils.degToRad(80);
/** Longest step of a flight, seconds: the autopilot loses its line when it corrects less often. */
const LONGEST_STEP = 1 / 50;

/** Mass of the drone over the mass of the ball, for the hit. */
const MASS_RATIO = 0.45;
const HIT_RESTITUTION = 0.35;
/** A boosted hit adds this on top of the collision, m/s along the hit and upward. */
const BOOST_KICK = 2.6;
const BOOST_LIFT = 1.15;

export const DRONE_RADIUS = 0.078;
/** Body height over width. */
export const DRONE_SQUASH = 0.42;

export type Pilot = {
  /** -1..1 each, in the drone's view frame. */
  forward: number;
  right: number;
  up: number;
  boost: boolean;
};

/** Flies the drone in the pilot's place: writes where it is and where it looks after another `dt` seconds. */
export type Guide = (dt: number) => void;

export type Drone = {
  position: Vector3;
  velocity: Vector3;
  /** Heading, radians; 0 looks along -Z. */
  yaw: number;
  /** Look angle, radians; positive looks up. */
  pitch: number;
  /** Visual lean, radians. */
  leanForward: number;
  leanRight: number;
  /** 0..1, for the rotors, the lamp and the sound. */
  effort: number;
  boosting: boolean;
  /** Speed into a surface or the ball during the last update, m/s. */
  bump: number;
  /** Has the drone while it is set, and keeps it clear of everything solid by itself. */
  guide: Guide | null;
  /** Speed of the rotors: 1 in the air, 0 while they stand still. */
  rotors: number;
  /** How much stronger the boost is, 0 to 1. */
  charge: number;
  /** How many times faster than in the room it flies here: 1 indoors and near walls (airspace.ts), more in the open. */
  stretch: number;
  /** How strong the push over the balcony's rail still is, 0 to 1 (rail-push.ts). */
  push: number;
  /** Puts the camera elsewhere once per frame, after it got its usual place behind the drone. */
  watch: ((dt: number) => void) | null;
};

export type BallHit = { speed: number; boosted: boolean };

const wanted = new Vector3();
const before = new Vector3();
const gained = new Vector3();
const normal = new Vector3();
const relative = new Vector3();
const from = new Vector3();

export function createDrone(position: Vector3, yaw: number): Drone {
  return {
    position: position.clone(),
    velocity: new Vector3(),
    yaw,
    pitch: 0,
    leanForward: 0,
    leanRight: 0,
    effort: 0,
    boosting: false,
    bump: 0,
    guide: null,
    rotors: 1,
    charge: 0,
    stretch: 1,
    push: 0,
    watch: null,
  };
}

export function look(drone: Drone, yawBy: number, pitchBy: number): void {
  if (drone.guide) return;
  drone.yaw += yawBy;
  drone.pitch = MathUtils.clamp(drone.pitch + pitchBy, -PITCH_LIMIT, PITCH_LIMIT);
}

export function viewDirection(drone: Pick<Drone, "yaw" | "pitch">, out: Vector3): Vector3 {
  const flat = Math.cos(drone.pitch);
  return out.set(-Math.sin(drone.yaw) * flat, Math.sin(drone.pitch), -Math.cos(drone.yaw) * flat);
}

/** What the drone can do where it is: its top speed and top climb, m/s, and how fast it reaches a speed, 1/s. */
export function powerOf({ charge, stretch, push }: Drone, boosting: boolean): { top: number; climb: number; response: number } {
  const pushed = push * MathUtils.lerp(1, PUSHED.charged, charge);
  const faster = stretch * (1 + PUSHED.speed * pushed);
  // It also stops faster with a charge: at that speed it would otherwise drift through half the room.
  const quicker = stretch ** -CALMER * (1 + PUSHED.response * pushed) * MathUtils.lerp(1, CHARGED.response, charge);
  if (!boosting) return { top: CRUISE * faster, climb: CLIMB * stretch, response: RESPONSE * quicker };
  return {
    top: BOOST * faster * MathUtils.lerp(1, CHARGED.speed, charge),
    climb: CLIMB * BOOST_CLIMB * stretch * MathUtils.lerp(1, CHARGED.climb, charge),
    response: BOOST_RESPONSE * quicker,
  };
}

/** The way that the pilot asks for along the view and to the side, at most 1 long. The climb comes on top. */
export function askedWay(drone: Pick<Drone, "yaw" | "pitch">, pilot: Pilot, out: Vector3): Vector3 {
  viewDirection(drone, out).multiplyScalar(pilot.forward);
  out.x += Math.cos(drone.yaw) * pilot.right;
  out.z -= Math.sin(drone.yaw) * pilot.right;
  if (out.lengthSq() > 1) out.normalize();
  return out;
}

/** Changes the speed towards what the pilot asks. */
function chase(drone: Drone, pilot: Pilot, dt: number): void {
  const asked = Math.hypot(pilot.forward, pilot.right, pilot.up);
  drone.boosting = pilot.boost && asked > 0.1;
  const { velocity } = drone;
  const { top, climb, response } = powerOf(drone, drone.boosting);

  askedWay(drone, pilot, wanted).multiplyScalar(top);
  wanted.y = MathUtils.clamp(wanted.y + pilot.up * climb, -top, top);
  askAtEdge(drone.position, wanted);

  // It slows down and turns as readily as in the room: from its speed in the open it would otherwise drift far.
  const slows = velocity.dot(wanted) < velocity.lengthSq();
  velocity.lerp(wanted, 1 - Math.exp(-response * (slows ? drone.stretch ** CALMER : 1) * dt));
  slowAtEdge(drone.position, velocity, dt);
}

function move(drone: Drone, dt: number, colliders: readonly Solid[]): void {
  const travel = drone.velocity.length() * dt;
  const steps = Math.max(1, Math.ceil(travel / (DRONE_RADIUS * DRONE_SQUASH * MAX_TRAVEL)));
  for (let i = 0; i < steps; i++) {
    drone.position.addScaledVector(drone.velocity, dt / steps);
    for (const collider of colliders) {
      collider.resolve(
        drone.position,
        DRONE_RADIUS,
        (n) => {
          const into = drone.velocity.dot(n);
          if (into >= 0) return;
          drone.bump = Math.max(drone.bump, -into);
          // A soft bounce off the ring keeps it from sticking to walls.
          drone.velocity.addScaledVector(n, -into * 1.25);
        },
        DRONE_SQUASH,
      );
    }
  }
}

/** Flies a long frame in short steps, so that a slow device flies the same way. `part` is the share of the frame. */
export function inSteps(drone: Drone, delta: number, fly: (dt: number, part: number) => void): void {
  const steps = Math.max(1, Math.ceil(delta / LONGEST_STEP - 1e-3));
  let bump = 0;
  for (let i = 0; i < steps; i++) {
    fly(delta / steps, 1 / steps);
    bump = Math.max(bump, drone.bump);
  }
  drone.bump = bump;
}

export function updateDrone(drone: Drone, pilot: Pilot, delta: number, colliders: readonly Solid[]): void {
  const dt = Math.min(Math.max(delta, 0), 0.05);
  drone.bump = 0;
  if (dt === 0) return;

  before.copy(drone.velocity);
  if (drone.guide) {
    from.copy(drone.position);
    drone.boosting = false;
    drone.guide(dt);
    drone.velocity.subVectors(drone.position, from).divideScalar(dt);
    gained.subVectors(drone.velocity, before).divideScalar(dt);
  } else {
    chase(drone, pilot, dt);
    gained.subVectors(drone.velocity, before).divideScalar(dt);
    move(drone, dt, colliders);
  }

  // Lean into the acceleration, plus a little into the speed against air drag, both as in the room.
  const ahead = -Math.sin(drone.yaw) * gained.x - Math.cos(drone.yaw) * gained.z;
  const side = Math.cos(drone.yaw) * gained.x - Math.sin(drone.yaw) * gained.z;
  const speedAhead = -Math.sin(drone.yaw) * drone.velocity.x - Math.cos(drone.yaw) * drone.velocity.z;
  const speedSide = Math.cos(drone.yaw) * drone.velocity.x - Math.sin(drone.yaw) * drone.velocity.z;
  const lean = (a: number, v: number): number =>
    MathUtils.clamp(Math.atan((a + v * 1.6) / GRAVITY / drone.stretch) * 1.5, -MAX_LEAN, MAX_LEAN);
  drone.leanForward = MathUtils.damp(drone.leanForward, lean(ahead, speedAhead), 9, dt);
  drone.leanRight = MathUtils.damp(drone.leanRight, lean(side, speedSide), 9, dt);
  const work = Math.min(1, 0.25 + drone.push + drone.velocity.length() / BOOST / drone.stretch + Math.max(0, gained.y) * 0.04);
  drone.effort = MathUtils.damp(drone.effort, drone.boosting ? 1 : work, 6, dt);
}

/** Drone against ball. Returns the hit when they touch while closing, and knocks the drone back. */
export function hitBall(drone: Drone, ball: Ball): BallHit | null {
  normal.subVectors(ball.position, drone.position);
  // The drone is flat: measure in the space where it is a sphere.
  const reach = ball.radius + DRONE_RADIUS;
  const reachY = ball.radius + DRONE_RADIUS * DRONE_SQUASH;
  const depth = Math.hypot(normal.x / reach, normal.y / reachY, normal.z / reach);
  if (depth >= 1) return null;
  if (depth < 1e-6) normal.set(0, 1, 0);
  const overlap = (1 - depth) * reach;
  normal.normalize();
  drone.position.addScaledVector(normal, -overlap * 0.6);
  ball.position.addScaledVector(normal, overlap * 0.4);

  // The ball and the goal are made for the usual boost: what a charge adds to the speed ends here, without a blow.
  const over = drone.velocity.dot(normal) - BOOST;
  if (over > 0) drone.velocity.addScaledVector(normal, -over);
  const closing = relative.subVectors(drone.velocity, ball.velocity).dot(normal);
  wake(ball);
  if (closing <= 0) return null;
  const impulse = ((1 + HIT_RESTITUTION) * closing) / (1 + 1 / MASS_RATIO);
  const boosted = drone.boosting && closing > 0.6;
  ball.velocity.addScaledVector(normal, impulse);
  drone.velocity.addScaledVector(normal, -impulse / MASS_RATIO);
  if (boosted) {
    ball.velocity.addScaledVector(normal, BOOST_KICK);
    ball.velocity.y += BOOST_LIFT;
    drone.velocity.addScaledVector(normal, -0.9);
  }
  drone.bump = Math.max(drone.bump, closing);
  return { speed: closing, boosted };
}
