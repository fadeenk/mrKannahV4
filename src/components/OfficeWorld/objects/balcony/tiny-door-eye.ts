import { MathUtils, Matrix4, Quaternion, Vector3, type PerspectiveCamera } from "three";
import { viewDirection, type Drone } from "../../sim/drone.ts";
import type { Solids } from "../../sim/solids.ts";

const STAGE = new Vector3(2.646, 0.046, 0.215);
const AT_DOOR = 1.1;
const LOOKS = 0.5;
const FAR = 0.3;
const ASIDE = [0.27, 0.45, 0.08, 0.7, -0.2, -0.45, -0.75] as const;
const RAISED = [0.21, 0.45] as const;
const PAST_DRONE = 0.085;
const FROM_DRONE = 0.14;
const CLEAR = 0.05;
const AROUND = 0.18;
const COMES = 1.25;
const GOES = 1.1;
const HURRIES = 0.45;
const MOVED = 0.06;
const TURNED = 0.1;

const line = new Vector3();
const off = new Vector3();
const turned = new Quaternion();
const facing = new Matrix4();
const UP = new Vector3(0, 1, 0);

export class DoorEye {
  private readonly at = new Vector3();
  private readonly place = new Vector3();
  private yaw = 0;
  private pitch = 0;
  private share = 0;
  private comes = false;
  private hurries = false;
  private readonly camera: PerspectiveCamera;
  private readonly solids: Pick<Solids, "cast">;

  constructor(camera: PerspectiveCamera, solids: Pick<Solids, "cast">) {
    this.camera = camera;
    this.solids = solids;
  }

  begin(drone: Drone): void {
    this.comes = this.atDoor(drone) && ASIDE.some((aside) => RAISED.some((raised) => this.sees(aside, raised, drone.position)));
    this.hurries = false;
    this.place.copy(drone.position);
    this.yaw = drone.yaw;
    this.pitch = drone.pitch;
  }

  end(): void {
    this.comes = false;
  }

  get on(): boolean {
    return this.comes || this.share > 0;
  }

  private atDoor(drone: Drone): boolean {
    const away = line.subVectors(STAGE, drone.position).length();
    return away < AT_DOOR && line.dot(viewDirection(drone, off)) > LOOKS * away;
  }

  private sees(aside: number, raised: number, drone: Vector3): boolean {
    line.set(-Math.sin(aside) * Math.cos(raised), Math.sin(raised), Math.cos(aside) * Math.cos(raised));
    const along = MathUtils.clamp(off.subVectors(drone, STAGE).dot(line), 0, FAR);
    if (off.addScaledVector(line, -along).length() < PAST_DRONE) return false;
    this.at.copy(STAGE).addScaledVector(line, FAR);
    if (this.at.distanceTo(drone) < FROM_DRONE) return false;
    off.copy(STAGE).addScaledVector(line, CLEAR);
    return this.solids.cast(off, line, FAR) >= FAR;
  }

  update(dt: number, drone: Drone): void {
    if (this.comes) {
      const turnedBy = Math.max(Math.abs(drone.yaw - this.yaw), Math.abs(drone.pitch - this.pitch));
      if (turnedBy > TURNED || drone.position.distanceTo(this.place) > MOVED) {
        this.comes = false;
        this.hurries = true;
      }
    }
    const step = this.comes ? dt / COMES : -dt / (this.hurries ? HURRIES : GOES);
    this.share = MathUtils.clamp(this.share + step, 0, 1);
    if (this.share === 0) return;
    const { camera, at } = this;
    const share = MathUtils.smootherstep(this.share, 0, 1);
    line.subVectors(at, camera.position);
    const passes = MathUtils.clamp(off.subVectors(drone.position, camera.position).dot(line) / line.lengthSq(), 0.05, 0.95);
    off.copy(camera.position).addScaledVector(line, passes).sub(drone.position);
    const gap = Math.max(off.length(), 1e-4);
    camera.position.lerp(at, share);
    if (gap < AROUND) {
      const beside = share < passes ? share / passes : (1 - share) / (1 - passes);
      camera.position.addScaledVector(off, (AROUND / gap - 1) * MathUtils.smoothstep(beside, 0, 1));
    }
    turned.setFromRotationMatrix(facing.lookAt(at, STAGE, UP));
    camera.quaternion.slerp(turned, share);
    camera.updateMatrixWorld();
  }
}
