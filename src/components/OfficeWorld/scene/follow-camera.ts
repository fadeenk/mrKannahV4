import { MathUtils, Vector3 } from "three";
import { OPENING_VIEW } from "../../../data/office-world.ts";
import { tallIn, type LensCamera } from "../render/lens.ts";
import { fromHome, outdoors } from "../sim/airspace.ts";
import type { Solid } from "../sim/collider.ts";
import { viewDirection, type Drone } from "../sim/drone.ts";

/** Metres behind and above the drone, and how far ahead of it and over it the camera looks. */
const BEHIND = 0.36;
const ABOVE = 0.15;
const AHEAD = 0.7;
const OVER = 0.085;
/** Metres that a longer lens looks higher, by how much longer it is: it shows less sky, and there stands the moon. */
const HIGHER = 0.145;
/** Room the camera keeps to a wall, so its near plane never cuts in. */
const CLEARANCE = 0.035;
/** A boost in the room opens the lens this much. */
const BOOST = Math.tan(MathUtils.degToRad(36)) / Math.tan(MathUtils.degToRad(30));
/** Outdoors it does not, or the whole row would shrink with every boost: the camera steps back instead, metres. */
const STEP_BACK = 0.07;
/** The drone's push over the balcony's rail leaves the camera behind this much more, metres. */
const PUSH_BACK = 0.16;
/** Seconds in which the lens changes on the way through the window, and for a visitor who asked for less motion. */
const CHANGES = 1.5;
const CHANGES_CALM = 2.6;
/** The flight from the opening view to the drone, seconds, and how much faster it goes once the visitor flies. */
const OPENING = 2.8;
const HURRY = 2.5;
/** Speed at which the visitor counts as flying, m/s. */
const FLYING = 0.15;

const ray = new Vector3();
const wanted = new Vector3();
const from = new Vector3();
const target = new Vector3();
const moved = new Vector3();
const UP = new Vector3(0, 1, 0);

/**
 * Where the camera stands and aims, in free air, for a drone at `position` that looks along `direction`. Behind a lens that
 * is `longer` than the one of the room it stands back, so that the drone keeps its size, and lower.
 */
export function behindDrone(position: Vector3, direction: Vector3, pitch: number, at: Vector3, aim: Vector3, longer = 1): void {
  at.copy(position).addScaledVector(direction, -BEHIND * longer).addScaledVector(UP, (ABOVE / longer) * Math.cos(pitch));
  aim.copy(position).addScaledVector(direction, AHEAD).addScaledVector(UP, OVER + HIGHER * (longer - 1));
}

/** The view from behind the drone. It swings with the drone, and closes in when something is in the way. */
export class FollowCamera {
  private readonly at = new Vector3();
  private readonly aim = new Vector3();
  /** Where the drone was in the last frame. */
  private readonly last = new Vector3();
  private reach = 1;
  /** Share of the step back that is taken. */
  private back = 0;
  /** The same for the push over the rail. */
  private pushed = 0;
  /** Share of the change to the outdoor lens that is done, and of what a boost opens the lens of the room. */
  private outside = 0;
  private boost = 0;
  private watched = false;
  private shake = 0;
  private started = false;
  /** Share of the opening flight that is done; 1 when the camera is behind the drone. */
  private opened = 1;
  private leaving = false;
  private time = 0;

  private readonly camera: LensCamera;

  constructor(camera: LensCamera) {
    this.camera = camera;
    camera.near = 0.012;
    camera.far = 720;
    camera.lens.set(camera, 0, 1);
    camera.updateProjectionMatrix();
  }

  /** 0 when the camera is so close that the drone would fill the view, 1 at the normal distance. */
  get room(): number {
    return MathUtils.smoothstep(this.reach * BEHIND, 0.07, 0.15);
  }

  /** Behind the drone at once. Ends the opening view too. */
  cut(): void {
    this.started = false;
    this.opened = 1;
  }

  /** Waits at the opening view until `leave`. */
  open(): void {
    this.opened = 0;
    this.leaving = false;
  }

  /** Flies from the opening view to the drone. */
  leave(): void {
    this.leaving = true;
  }

  update(drone: Drone, delta: number, colliders: readonly Solid[], calm: boolean): void {
    const { camera } = this;
    viewDirection(drone, ray);
    // Look down: the camera rises over the drone. Look up: it sinks below, so the drone stays in the picture.
    let high = ABOVE * 0.4;
    // Close under a sign or a canopy this point would lie inside it, and the camera would leave through its top.
    for (const collider of colliders) high = Math.min(high, collider.cast(drone.position, UP, ABOVE * 0.4 + CLEARANCE) - CLEARANCE);
    from.copy(drone.position).addScaledVector(UP, Math.max(0, high));
    const boosting = drone.boosting && !calm;
    const out = outdoors(drone.position);
    this.back = MathUtils.damp(this.back, boosting && out ? 1 : 0, 5, delta);
    this.pushed = MathUtils.damp(this.pushed, calm ? 0 : drone.push, drone.push > this.pushed ? 12 : 5, delta);
    this.boost = MathUtils.damp(this.boost, boosting && !out ? 1 : 0, 5, delta);
    // What takes the camera, such as the fountain show, made its views for the lens of the room.
    const watched = drone.watch !== null;
    const longer = out && !watched;
    const jumps = !this.started || (calm && watched !== this.watched);
    this.watched = watched;
    const part = jumps ? 1 : delta / (calm ? CHANGES_CALM : CHANGES);
    this.outside = MathUtils.clamp(this.outside + (longer ? part : -part), 0, 1);
    camera.lens.set(camera, MathUtils.smoothstep(this.outside, 0, 1), 1 + (BOOST - 1) * this.boost);
    const stretched = tallIn(camera.aspect) / camera.lens.usual;
    behindDrone(drone.position, ray, drone.pitch, wanted, target, stretched);
    wanted.addScaledVector(ray, -STEP_BACK * this.back - PUSH_BACK * stretched * this.pushed);

    ray.subVectors(wanted, from);
    const full = ray.length();
    ray.divideScalar(full);
    let open = full + CLEARANCE;
    for (const collider of colliders) open = Math.min(open, collider.cast(from, ray, full + CLEARANCE));
    const free = MathUtils.clamp((open - CLEARANCE) / full, 0.02, 1);
    // In at once, out slowly: the wall must never show its back.
    this.reach = free < this.reach ? free : MathUtils.damp(this.reach, free, 3.5, delta);
    wanted.copy(from).addScaledVector(ray, full * this.reach);

    if (!this.started) {
      this.started = true;
      this.reach = free;
      this.at.copy(wanted);
      this.aim.copy(target);
      this.last.copy(drone.position);
    }
    // In the open the camera goes along with the drone, so that it lags no more behind it than in the room.
    moved.subVectors(drone.position, this.last).multiplyScalar(1 - 1 / drone.stretch);
    this.last.copy(drone.position);
    this.at.add(moved);
    this.aim.add(moved);
    const follow = calm ? 40 : 11;
    this.at.lerp(wanted, 1 - Math.exp(-follow * delta));
    this.aim.lerp(target, 1 - Math.exp(-(follow + 7) * delta));
    if (fromHome(drone.position) > 0) this.keepInSight(colliders);
    for (const collider of colliders) collider.resolve(this.at, CLEARANCE * 0.7);

    this.shake = calm ? 0 : Math.max(0, Math.min(0.012, this.shake + drone.bump * 0.004) - delta * 0.03);
    camera.position.copy(this.at);
    ray.copy(this.aim);
    if (this.opened < 1) this.opening(drone, delta, calm);
    camera.position.x += (Math.random() - 0.5) * this.shake;
    camera.position.y += (Math.random() - 0.5) * this.shake;
    camera.up.copy(UP);
    camera.lookAt(ray);
    if (!calm) camera.rotateZ(-drone.leanRight * 0.14);
    camera.updateMatrixWorld();
  }

  /** Around a corner at speed, the way the camera takes can lead through the house: it stays on the drone's side. */
  private keepInSight(colliders: readonly Solid[]): void {
    ray.subVectors(this.at, from);
    const full = ray.length();
    if (full < CLEARANCE) return;
    ray.divideScalar(full);
    let open = full + CLEARANCE;
    for (const collider of colliders) open = Math.min(open, collider.cast(from, ray, open));
    if (open < full + CLEARANCE) this.at.copy(from).addScaledVector(ray, Math.max(0, open - CLEARANCE));
  }

  /** Moves the camera and its aim (in `ray`) from the opening view towards the drone. */
  private opening(drone: Drone, delta: number, calm: boolean): void {
    const { camera } = this;
    this.time += delta;
    if (this.leaving) {
      const hurry = drone.velocity.length() > FLYING ? HURRY : 1;
      this.opened = calm ? 1 : Math.min(1, this.opened + (delta * hurry) / OPENING);
    }
    const share = MathUtils.smootherstep(this.opened, 0, 1);
    from.set(...OPENING_VIEW.position);
    if (!calm) from.x += Math.sin(this.time * 0.21) * 0.07;
    camera.position.lerpVectors(from, this.at, share);
    ray.lerpVectors(target.set(...OPENING_VIEW.target), this.aim, share);
  }
}
