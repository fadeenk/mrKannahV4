import { Quaternion, Vector3 } from "three";
import type { Solid } from "./collider.ts";

/** The soccer ball: a hollow sphere with spin, so it rolls, curves and settles like a real one. */

export const GRAVITY = 9.81;
const STEP = 1 / 240;
const MAX_FRAME = 0.05;
const FRICTION = 0.55;
/** Hollow sphere: moment of inertia over mass x radius squared. */
const INERTIA = 2 / 3;
/** Rolling losses, as in /office: exponential (1/s) plus constant (m/s^2). */
const ROLL_DRAG = 0.42;
const ROLL_DECEL = 0.22;
const AIR_DRAG = 0.06;
/** A bounce slower than this does not leave the surface. */
const SETTLE_SPEED = 0.35;
const REST_SPEED = 0.03;
const REST_SECONDS = 0.25;
/** A ball held between edges trembles about this fast and never comes to a stop: it rests after a longer look. */
const HELD_SPEED = 0.1;
const HELD_SECONDS = 1;
const MAX_SPEED = 7;

export type Ball = {
  radius: number;
  position: Vector3;
  velocity: Vector3;
  /** Angular velocity, rad/s. */
  spin: Vector3;
  rotation: Quaternion;
  resting: boolean;
  /** Seconds that it has stood, and that something has held it, for the way into rest. */
  still: number;
  held: number;
  accumulated: number;
  /** Hardest hit against a surface in the last frame, m/s: drives the sound. */
  impact: number;
};

const slip = new Vector3();
const arm = new Vector3();
const turn = new Quaternion();
const axis = new Vector3();

export function createBall(position: Vector3, radius: number, rotation = new Quaternion()): Ball {
  return {
    radius,
    position: position.clone(),
    velocity: new Vector3(),
    spin: new Vector3(),
    rotation: rotation.clone(),
    resting: true,
    still: 0,
    held: 0,
    accumulated: 0,
    impact: 0,
  };
}

export function wake(ball: Ball): void {
  ball.resting = false;
  ball.still = ball.held = 0;
}

/** One contact: bounce along the normal, then friction that trades slide for spin. */
function touch(ball: Ball, normal: Vector3, restitution: number): void {
  const into = ball.velocity.dot(normal);
  if (into >= 0) return;
  ball.impact = Math.max(ball.impact, -into);
  const bounce = -into > SETTLE_SPEED ? restitution : 0;
  const hit = -into * (1 + bounce);
  ball.velocity.addScaledVector(normal, hit);

  arm.copy(normal).multiplyScalar(-ball.radius);
  slip.crossVectors(ball.spin, arm).add(ball.velocity);
  slip.addScaledVector(normal, -slip.dot(normal));
  const speed = slip.length();
  if (speed < 1e-6) return;
  const grip = Math.min(FRICTION * hit, speed / (1 + 1 / INERTIA));
  slip.multiplyScalar(-grip / speed);
  ball.velocity.add(slip);
  ball.spin.add(arm.cross(slip).multiplyScalar(1 / (INERTIA * ball.radius * ball.radius)));
}

function step(ball: Ball, h: number, colliders: readonly Solid[]): void {
  ball.velocity.y -= GRAVITY * h;
  ball.velocity.multiplyScalar(Math.exp(-AIR_DRAG * h)).clampLength(0, MAX_SPEED);
  ball.position.addScaledVector(ball.velocity, h);

  let grounded = false;
  let touched = false;
  for (const collider of colliders) {
    collider.resolve(ball.position, ball.radius, (normal) => {
      touched = true;
      if (normal.y > 0.6) grounded = true;
      touch(ball, normal, collider.restitution);
    });
  }

  if (grounded) {
    const planar = Math.hypot(ball.velocity.x, ball.velocity.z);
    const next = Math.max(0, planar * Math.exp(-ROLL_DRAG * h) - ROLL_DECEL * h);
    const keep = planar > 1e-6 ? next / planar : 0;
    ball.velocity.x *= keep;
    ball.velocity.z *= keep;
    ball.spin.multiplyScalar(keep);
  }

  const rate = ball.spin.length();
  if (rate > 1e-5) {
    turn.setFromAxisAngle(axis.copy(ball.spin).divideScalar(rate), rate * h);
    ball.rotation.premultiply(turn);
  }

  const speed = ball.velocity.length();
  ball.still = grounded && speed < REST_SPEED ? ball.still + h : 0;
  ball.held = touched && speed < HELD_SPEED ? ball.held + h : 0;
  if (ball.still > REST_SECONDS || ball.held > HELD_SECONDS) {
    ball.resting = true;
    ball.velocity.set(0, 0, 0);
    ball.spin.set(0, 0, 0);
  }
}

/** `fine` is the length of one step: a rehearsal may take longer ones. */
export function updateBall(ball: Ball, delta: number, colliders: readonly Solid[], fine = STEP): void {
  ball.impact = 0;
  if (ball.resting) return;
  ball.accumulated += Math.min(Math.max(delta, 0), MAX_FRAME);
  while (ball.accumulated >= fine && !ball.resting) {
    step(ball, fine, colliders);
    ball.accumulated -= fine;
  }
  ball.rotation.normalize();
}

/** Speed along the floor and upward, m/s. The lob goes over what fences a ball in. */
const KICKS = { gentle: [1.2, 0.35], full: [2.6, 1.35], lob: [1.6, 3.5] } as const;
export type KickKind = keyof typeof KICKS;

/** A click or tap: away from the clicked point and up, like /office. */
export function kick(ball: Ball, from: Vector3, kind: KickKind = "full"): void {
  const out = slip.subVectors(ball.position, from).setY(0);
  if (out.lengthSq() < 1e-8) out.set(0, 0, -1);
  out.normalize();
  const [speed, up] = KICKS[kind];
  wake(ball);
  ball.velocity.set(out.x * speed, up, out.z * speed);
}
