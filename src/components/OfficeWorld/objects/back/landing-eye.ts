import { MathUtils, Quaternion, Vector3 } from "three";
import type { LensCamera } from "../../render/lens.ts";
import type { Drone } from "../../sim/drone.ts";
import type { Overlay } from "../../use/overlay.ts";
import { OUT, PLATE } from "./landing-flight.ts";

/** What the eye looks at, over the plate, and from where: to the left of the nose and above it, radians. */
const AIM = new Vector3(PLATE.x, PLATE.y + 0.016, PLATE.z + 0.012);
const ASIDE = 0.52;
const ABOVE = 0.42;
/** It drifts this far to each side, radians, once in so many seconds. */
const DRIFT = 0.055;
const DRIFT_SECONDS = 17;
/** Half the width and height that must be in the free part of the window, and how much of it they may fill. */
const HALF = { across: 0.142, up: 0.1 } as const;
const FILL = 0.86;
const NEAREST = 0.3;
const FARTHEST = 0.95;
/** Seconds from behind the drone to this view, and least seconds home once the drone is out of the bay. */
const COMING = 1.7;
const HOME = 0.8;
/** The eye makes room to its side while the drone passes it, metres. */
const PASS = 0.24;
/** It waits this long for a drone that the visitor has again to come out of the bay, seconds. */
const PATIENCE = 0.3;
/** It has caught the leaving drone after so many seconds. */
const CATCH = 0.45;
/** Metres in front of the usual camera that it looks at (scene/follow-camera.ts). */
const AHEAD = 1.06;

const at = new Vector3();
const aim = new Vector3();
const usualAim = new Vector3();
const usual = { at: new Vector3(), turn: new Quaternion() };

/**
 * The camera while the drone is in the bay. The usual one hangs behind the drone, which would be inside the shelf.
 * It writes the camera after the world has put it behind the drone, so that it can also give it back smoothly.
 */
export class PadEye {
  private mode: "off" | "there" | "home" = "off";
  private share = 0;
  private since = 0;
  /** Seconds since the pad gave the drone back. */
  private unled = 0;
  private readonly fromAt = new Vector3();
  private readonly fromAim = new Vector3();
  private readonly nowAim = new Vector3();
  private readonly camera: LensCamera;

  constructor(camera: LensCamera) {
    this.camera = camera;
  }

  get on(): boolean {
    return this.mode !== "off";
  }

  /** From where the camera is to the view of the pad. */
  go(calm: boolean): void {
    if (this.mode === "there") return;
    const { camera, fromAt, fromAim } = this;
    fromAt.copy(camera.position);
    if (this.mode === "home") fromAim.copy(this.nowAim);
    else fromAim.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(0.8).add(fromAt);
    this.mode = "there";
    this.share = calm ? 1 : 0;
  }

  /** Follows the drone out, and ends behind it. */
  leave(): void {
    if (this.mode !== "there") return;
    this.mode = "home";
    this.share = this.since = this.unled = 0;
    this.fromAt.copy(this.camera.position);
    this.fromAim.copy(this.nowAim);
  }

  /** The usual camera has it at once. */
  end(): void {
    this.mode = "off";
  }

  update(dt: number, time: number, drone: Drone, covered: Overlay["covered"], calm: boolean): void {
    if (this.mode === "off") return;
    const { camera, nowAim } = this;
    if (this.mode === "there") {
      this.share = Math.min(1, this.share + dt / COMING);
      const share = MathUtils.smootherstep(this.share, 0, 1);
      this.view(covered, calm ? 0 : Math.sin((time / DRIFT_SECONDS) * Math.PI * 2) * DRIFT);
      camera.position.lerpVectors(this.fromAt, at, share);
      nowAim.lerpVectors(this.fromAim, AIM, share);
      camera.up.set(0, 1, 0);
      camera.lookAt(nowAim);
    } else this.comeHome(dt, drone);
    camera.updateMatrixWorld();
  }

  private comeHome(dt: number, { position: drone, guide }: Drone): void {
    const { camera, nowAim } = this;
    usual.at.copy(camera.position);
    usual.turn.copy(camera.quaternion);
    usualAim.set(0, 0, -1).applyQuaternion(usual.turn).multiplyScalar(AHEAD).add(usual.at);
    this.since += dt;
    // It turns with the drone as that passes. A drone that then goes elsewhere takes the eye along all the same.
    const passed = MathUtils.clamp((drone.z - PLATE.z - 0.04) / (OUT.z - PLATE.z - 0.04), 0, 1);
    this.unled = guide ? 0 : this.unled + dt;
    const free = drone.z > (OUT.z + PLATE.z) / 2 || this.unled > PATIENCE;
    this.share = Math.max(passed, this.share + (free ? dt / HOME : 0));
    if (this.share >= 1) {
      this.end();
      return;
    }
    const share = MathUtils.smootherstep(this.share, 0, 1);
    camera.position.lerpVectors(this.fromAt, usual.at, share).x -= PASS * Math.sin(Math.PI * share);
    aim.lerpVectors(this.fromAim, drone, MathUtils.smoothstep(this.since, 0, CATCH));
    nowAim.lerpVectors(aim, usualAim, MathUtils.smoothstep(share, 0.4, 1));
    camera.up.set(0, 1, 0);
    camera.lookAt(nowAim);
    camera.quaternion.slerp(usual.turn, MathUtils.smoothstep(share, 0.7, 1));
  }

  /** Puts `at` so far from the pad that it fits in what the panel leaves free. */
  private view(covered: Overlay["covered"], drift: number): void {
    const tan = this.camera.lens.tall * FILL;
    const across = HALF.across / (tan * this.camera.aspect * (1 - covered.right));
    const up = HALF.up / (tan * (1 - covered.bottom));
    const far = MathUtils.clamp(Math.max(across, up) + 0.05, NEAREST, FARTHEST);
    const aside = ASIDE + drift;
    at.set(-Math.sin(aside) * Math.cos(ABOVE), Math.sin(ABOVE), Math.cos(aside) * Math.cos(ABOVE));
    at.multiplyScalar(far).add(AIM);
  }
}
