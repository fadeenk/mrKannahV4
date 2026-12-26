import { Color, Matrix4, Mesh, Quaternion, Vector3, type MeshStandardMaterial, type Object3D } from "three";
import { spring, stepSpring } from "@site/src/components/OfficeScene/diegetic/spring";
import type { Frame, WorldContext } from "../../scene/feature";
import { hinge, marked, meshesNamed, type Thing } from "./nodes";
import type { FrameId } from "./places";

const OUT = 0.2;
const FACE = 0.85;
const PULL = 62;
const DRAG = 10.5;
const SHADE = 0.42;
const LOOSE = 0.15;

const toward = new Vector3();
const place = new Vector3();
const look = new Matrix4();
const facing = new Quaternion();
const sway = new Quaternion();
const UP = new Vector3(0, 1, 0);

function artOf(parts: readonly Object3D[]): Mesh {
  let art: Mesh | null = null;
  for (const part of parts)
    part.traverse((o) => {
      if (o instanceof Mesh && (o.name.includes("_Art") || (o.material as MeshStandardMaterial).name.startsWith("Art_")))
        art = o;
    });
  if (!art) throw new Error("No picture in the frame");
  return art;
}

export class HungFrame implements Thing {
  private readonly picture: Object3D;
  private readonly out: Vector3;
  private readonly lift = spring(0);
  private readonly paper: Color;
  private wanted = 0;

  constructor(
    private readonly world: WorldContext,
    root: Object3D,
    private readonly home: Vector3,
    private readonly homeTurn: Quaternion,
    parts: readonly Object3D[],
  ) {
    this.paper = (artOf(parts).material as MeshStandardMaterial).color;
    this.out = new Vector3(0, 0, 1).applyQuaternion(homeTurn);
    this.picture = hinge(root, home, homeTurn, parts);
  }

  use(): void {
    this.wanted = 1;
  }

  close(): void {
    this.wanted = 0;
  }

  update({ dt, time, night, calm }: Frame): void {
    const { picture, home, homeTurn, lift, out, world } = this;
    if (this.wanted === 0 && lift.x === 0 && lift.v === 0) return;
    const p = stepSpring(lift, calm ? 0 : this.wanted, dt, PULL, DRAG, calm);
    this.paper.setScalar(1 - SHADE * Math.max(0, p) * world.levels.lampOn.value * (0.35 + 0.65 * night));
    world.surfaces.loosen(picture, Math.min(1, Math.abs(p) / LOOSE));
    toward.subVectors(world.camera.position, home);
    toward.normalize().multiplyScalar(0.55).addScaledVector(out, 0.45);
    place.copy(home).addScaledVector(toward.normalize(), OUT * Math.max(0, p));
    look.lookAt(world.camera.position, place, UP);
    facing.setFromRotationMatrix(look);
    picture.position.copy(place);
    picture.quaternion.copy(homeTurn).slerp(facing, FACE * Math.min(1, Math.max(0, p)));
    sway.setFromAxisAngle(UP, Math.sin(time * 0.9) * 0.02 * p);
    picture.quaternion.premultiply(sway);
  }

  dispose(): void {
    this.paper.setScalar(1);
  }
}

export class WallFrame extends HungFrame {
  constructor(world: WorldContext, id: FrameId) {
    const { room } = world;
    const { centre, turn } = marked(room, `HIT_showcase_${id}`);
    super(world, room, centre, turn, meshesNamed(room, `S_showcase_HLframe${id.replace("_", "")}_`));
  }
}
