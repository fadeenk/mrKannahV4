import { Mesh, PlaneGeometry, Quaternion, Vector3, type MeshStandardMaterial, type Object3D } from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import { smoothstep, uniform, uv, vec4 } from "three/tsl";
import {
  dieTargetQuaternion,
  readDieFaces,
  type DieFace,
} from "@site/src/components/OfficeScene/diegetic/playground-die";
import type { Frame, WorldContext } from "../../scene/feature";
import { DIE_HALF, levelled, poseAt, throwDie, type Block, type DiePose, type DieTable, type Throw } from "./die-physics.ts";
import { free, hinge, marked, meshesNamed, need, putInRoom, type Thing } from "./nodes";
import { ROOM_TILES } from "./room-tiles.ts";
import { drawHaunt, hauntRoll } from "./state";

/** Speed at which a used box starts to tip, rad/s, and what pulls it back, rad/s^2. At 7 degrees Betrayal meets Tsuro. */
const TIP = 1;
const TIP_BACK = 5.5;
const TIP_BOUNCE = 0.34;
/** Distance from its place in the bake at which the die has all its light from the open air. */
const LOOSE = 0.05;

type Box = { hinge: Object3D; at: Vector3; rest: Quaternion; axis: Vector3; angle: number; speed: number };

const tilt = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** The die's own cube turns with the node; its sides do not follow the node's axes. */
function cubeTurn(faces: readonly DieFace[]): Quaternion {
  const side = faces.reduce((a, b) => (Math.abs(b.normal.y) < Math.abs(a.normal.y) ? b : a)).normal;
  return new Quaternion().setFromAxisAngle(UP, Math.atan2(-side.z, side.x));
}

/** The five game boxes and the haunt die: any of them throws the die. */
export class Games implements Thing {
  private readonly die: Object3D;
  private readonly faces: readonly DieFace[];
  private readonly toCube: Quaternion;
  private readonly fromCube: Quaternion;
  private readonly table: DieTable;
  private readonly home = new Vector3();
  private readonly pose: DiePose = { position: new Vector3(), rotation: new Quaternion() };
  private readonly boxes = new Map<string, Box>();
  private readonly shadow: Mesh;
  private readonly dark = uniform(0);
  private thrown: Throw | null = null;
  private since = 0;
  private moved = false;
  private calm: boolean;

  constructor(private readonly world: WorldContext, calm: boolean) {
    const { room } = world;
    this.calm = calm;
    this.die = need(room, "DYN_die");
    this.faces = readDieFaces(this.die);
    this.toCube = cubeTurn(this.faces);
    this.fromCube = this.toCube.clone().invert();
    this.die.getWorldPosition(this.home);
    this.pose.position.copy(this.home);
    this.die.getWorldQuaternion(this.pose.rotation).multiply(this.toCube);

    for (const id of ["betrayal", "tsuro", "exit_cabin", "exit_pharaoh", "exit_advent"]) this.addBox(id);
    this.table = this.readTable();
    // The tiles lie flat, and a visitor reads the names on them from a low angle.
    for (const { material } of meshesNamed(room, "S_playground_HLbetrayal_RoomTile")) {
      const { map } = material as MeshStandardMaterial;
      if (map) map.anisotropy = Math.max(map.anisotropy, 8);
    }

    const m = new MeshBasicNodeMaterial();
    m.name = "DieShadow";
    m.transparent = true;
    m.depthWrite = false;
    m.colorNode = vec4(0, 0, 0, smoothstep(0.5, 0.16, uv().sub(0.5).length()).mul(this.dark));
    this.shadow = new Mesh(new PlaneGeometry(0.05, 0.05).rotateX(-Math.PI / 2), m);
    this.shadow.name = "DieShadow";
    this.shadow.renderOrder = 1;
    world.scene.add(this.shadow);
    this.castShadow();
  }

  private addBox(id: string): void {
    const { room } = this.world;
    const { centre, turn, size } = marked(room, `HIT_${id}`);
    const front = new Vector3(0, 1, 0).applyQuaternion(turn);
    const foot = centre.clone().addScaledVector(front, size.y / 2);
    foot.y = centre.y - size.z / 2;
    const parts = meshesNamed(room, `S_playground_HL${id.replace("_", "")}_`).filter((m) => !m.name.includes("RoomTile"));
    const rest = new Quaternion();
    // Turning about up x front tips the top of the box toward the room.
    const axis = new Vector3().crossVectors(UP, front).normalize();
    this.boxes.set(id, { hinge: hinge(room, foot, rest, parts), at: foot, rest, axis, angle: 0, speed: 0 });
  }

  private readTable(): DieTable {
    const { room } = this.world;
    const block = (id: string): Block => {
      const { centre, turn, size } = marked(room, `HIT_${id}`);
      return { centre, turn, half: size.divideScalar(2) };
    };
    const { x, y, z } = this.home;
    return {
      floor: y - DIE_HALF,
      blocks: [block("tsuro"), block("betrayal"), ...ROOM_TILES],
      keep: { minX: x - 0.09, maxX: x + 0.1, minZ: z - 0.034, maxZ: z + 0.3 },
      home: { x, z },
    };
  }

  /** A box or the die was used. */
  useBox(id: string): void {
    const box = this.boxes.get(id);
    if (box && !this.calm && box.angle === 0) box.speed = TIP;
    this.roll();
  }

  act(action: string): void {
    if (action === "roll") this.roll();
  }

  private roll(): void {
    const haunt = drawHaunt();
    this.moved = true;
    this.thrown = this.calm ? null : throwDie(this.pose, this.table);
    if (!this.thrown) {
      const value = 1 + Math.floor(Math.random() * 6);
      this.pose.position.copy(this.home);
      this.pose.rotation.copy(dieTargetQuaternion(this.faces, value, Math.random() * Math.PI * 2)).multiply(this.toCube);
      this.show();
      hauntRoll.write({ haunt, value });
      return;
    }
    this.since = 0;
    hauntRoll.write({ haunt, value: null });
  }

  /** The number on top of the die as it lies. */
  private read(): number {
    tilt.copy(this.pose.rotation).multiply(this.fromCube);
    const height = ({ normal }: DieFace): number => normal.clone().applyQuaternion(tilt).y;
    return this.faces.reduce((a, b) => (height(b) > height(a) ? b : a)).value;
  }

  private show(): void {
    const { die, pose, world } = this;
    putInRoom(die, pose.position, tilt.copy(pose.rotation).multiply(this.fromCube));
    // Once turned, the light baked on each face is on the wrong side, so the die never goes back to it.
    world.surfaces.loosen(die, this.thrown ? Math.min(1, pose.position.distanceTo(this.home) / LOOSE + this.since * 6) : 1);
    this.castShadow();
  }

  private castShadow(): void {
    const { pose, shadow } = this;
    const height = pose.position.y - this.home.y;
    shadow.position.set(pose.position.x, this.table.floor + 0.0008, pose.position.z);
    shadow.scale.setScalar(1 + height * 6);
    this.dark.value = 0.62 / (1 + height * 34);
  }

  update({ dt, calm }: Frame): void {
    this.calm = calm;
    for (const box of this.boxes.values()) {
      if (box.speed === 0 && box.angle === 0) continue;
      box.speed -= TIP_BACK * dt;
      box.angle += box.speed * dt;
      if (box.angle <= 0) {
        box.angle = 0;
        box.speed = -box.speed > 0.14 && !calm ? -box.speed * TIP_BOUNCE : 0;
      }
      box.hinge.quaternion.setFromAxisAngle(box.axis, box.angle).multiply(box.rest);
    }
    if (!this.thrown || !this.moved) return;
    this.since += dt;
    poseAt(this.thrown, this.since, this.pose);
    if (this.since >= this.thrown.seconds) {
      this.pose.rotation.copy(levelled(this.pose.rotation));
      this.pose.position.y = this.home.y;
      this.show();
      this.thrown = null;
      const roll = hauntRoll.read();
      if (roll) hauntRoll.write({ ...roll, value: this.read() });
      return;
    }
    this.show();
  }

  dispose(): void {
    free(this.shadow);
    hauntRoll.write(null);
  }
}
