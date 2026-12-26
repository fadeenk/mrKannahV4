import { MathUtils, Quaternion, Vector3 } from "three";
import type { LensCamera } from "../../render/lens.ts";
import type { Drone } from "../../sim/drone.ts";
import type { Overlay } from "../../use/overlay.ts";
import { OUT, PLATE } from "./landing-flight.ts";

const AIM = new Vector3(PLATE.x, PLATE.y + 0.016, PLATE.z + 0.012);
const ASIDE = 0.52;
const ABOVE = 0.42;
const DRIFT = 0.055;
const DRIFT_SECONDS = 17;
const HALF = { across: 0.142, up: 0.1 } as const;
const FILL = 0.86;
const NEAREST = 0.3;
const FARTHEST = 0.95;
const COMING = 1.7;
const HOME = 0.8;
const PASS = 0.24;
const PATIENCE = 0.3;
const CATCH = 0.45;
const AHEAD = 1.06;

const at = new Vector3();
const aim = new Vector3();
const usualAim = new Vector3();
const usual = { at: new Vector3(), turn: new Quaternion() };

export class PadEye {
  private mode: "off" | "there" | "home" = "off";
  private share = 0;
  private since = 0;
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

  go(calm: boolean): void {
    if (this.mode === "there") return;
    const { camera, fromAt, fromAim } = this;
    fromAt.copy(camera.position);
    if (this.mode === "home") fromAim.copy(this.nowAim);
    else fromAim.set(0, 0, -1).applyQuaternion(camera.quaternion).multiplyScalar(0.8).add(fromAt);
    this.mode = "there";
    this.share = calm ? 1 : 0;
  }

  leave(): void {
    if (this.mode !== "there") return;
    this.mode = "home";
    this.share = this.since = this.unled = 0;
    this.fromAt.copy(this.camera.position);
    this.fromAim.copy(this.nowAim);
  }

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
