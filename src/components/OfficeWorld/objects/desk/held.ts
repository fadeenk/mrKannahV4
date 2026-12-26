import {
  MathUtils,
  Matrix4,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type CanvasTexture,
  type Object3D,
} from "three";
import { Mesh } from "three/webgpu";
import { tallIn } from "../../render/lens.ts";
import type { ProbeLitSurface, Surfaces } from "../../render/surfaces";
import type { WorldContext } from "../../scene/feature";
import { behindDrone } from "../../scene/follow-camera";
import type { WorldObject } from "../types";

export type View = NonNullable<WorldObject["view"]>;

const FILL = { across: 0.86, up: 0.74 } as const;
const FOLLOW = 6;

const UP = new Vector3(0, 1, 0);
const ray = new Vector3();
const eye = new Vector3();
const aim = new Vector3();
const facing = new Matrix4();
const cameraTurn = new Quaternion();
const wantedAt = new Vector3();
const wantedTurn = new Quaternion();

export type Pose = { at: Vector3; turn: Quaternion };

type Size = {
  distance: number;
  width: number;
  height: number;
  raised?: number;
};

export class Hold {
  readonly pose: Pose = { at: new Vector3(), turn: new Quaternion() };
  private placed = false;

  constructor(
    private readonly world: Pick<WorldContext, "camera" | "drone">,
    private readonly view: View,
    private readonly size: Size,
  ) {}

  follow(track: Track, dt: number, calm: boolean): void {
    const { pose } = this;
    if (track.out) {
      this.find();
      const share = this.placed && !calm ? 1 - Math.exp(-dt * FOLLOW) : 1;
      pose.at.lerp(wantedAt, share);
      pose.turn.slerp(wantedTurn, share);
    }
    this.placed = track.at > 0;
  }

  private find(): void {
    const { camera, drone } = this.world;
    const { yaw, pitch } = this.view;
    const level = Math.cos(pitch);
    ray.set(-Math.sin(yaw) * level, Math.sin(pitch), -Math.cos(yaw) * level);
    behindDrone(drone.position, ray, pitch, eye, aim);
    cameraTurn.setFromRotationMatrix(facing.lookAt(eye, aim, UP));

    const right = (camera.view?.offsetX ?? 0) * 2;
    const bottom = (camera.view?.offsetY ?? 0) * 2;
    const tan = tallIn(camera.aspect);
    const distance = Math.max(
      this.size.distance,
      this.size.width / (2 * tan * camera.aspect * (1 - right) * FILL.across),
      this.size.height / (2 * tan * (1 - bottom) * FILL.up),
    );
    const raised = (this.size.raised ?? 0.2) * Math.max(0, 1 - bottom * 2);
    wantedAt.set(0, raised * tan * distance, -distance).applyQuaternion(cameraTurn).add(eye);
    wantedTurn.setFromRotationMatrix(facing.lookAt(eye, wantedAt, UP));
  }
}

export class Track {
  at = 0;
  private wanted = 0;

  constructor(
    private readonly outSeconds: number,
    private readonly backSeconds: number,
  ) {}

  get out(): boolean {
    return this.wanted === 1;
  }

  send(out: boolean): void {
    this.wanted = out ? 1 : 0;
  }

  step(dt: number, calm: boolean): boolean {
    const before = this.at;
    if (calm) this.at = this.wanted;
    else if (this.wanted > this.at) this.at = Math.min(1, this.at + dt / this.outSeconds);
    else if (this.wanted < this.at) this.at = Math.max(0, this.at - dt / this.backSeconds);
    return this.at > 0 || before > 0;
  }
}

export function part(t: number, from: number, to: number): number {
  return MathUtils.smootherstep(t, from, to);
}

export function printFace(surfaces: Surfaces, map: CanvasTexture, width: number, height: number, glow: number): Print {
  const m = surfaces.live();
  m.map = map;
  m.emissiveMap = map;
  m.emissive.setRGB(1, 1, 1);
  m.emissiveIntensity = glow;
  m.roughness = 0.7;
  m.transparent = true;
  const mesh = new Mesh(new PlaneGeometry(width, height), m);
  mesh.receiveShadow = true;
  mesh.visible = false;
  return { mesh, material: m, map };
}

type Print = { mesh: Mesh; material: ProbeLitSurface; map: CanvasTexture };

export function showPrint(print: Print, share: number, glow: number, shade = 1): void {
  const shown = share > 0;
  if (print.mesh.visible && !shown) print.map.dispose();
  print.mesh.visible = shown;
  print.material.opacity = share;
  print.material.emissiveIntensity = glow;
  print.material.color.setScalar(shade);
}

export function dropPrint(print: Print): void {
  print.mesh.removeFromParent();
  print.mesh.geometry.dispose();
  print.material.dispose();
  print.map.dispose();
}

export function mover(room: Object3D, name: string): Object3D {
  const node = room.getObjectByName(name);
  if (!node) throw new Error(`world.glb has no ${name}`);
  return node;
}

export function printShade(night: number, z: number): number {
  return MathUtils.lerp(MathUtils.lerp(0.36, 0.9, MathUtils.smoothstep(-z, 0.2, 2.2)), 1, night);
}

export function printGlow(night: number): number {
  return MathUtils.lerp(0.04, 0.2, night);
}
