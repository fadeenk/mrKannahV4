import { Color, Matrix4, Mesh, Quaternion, Vector3, type MeshStandardMaterial, type Object3D } from "three";
import { spring, stepSpring } from "@site/src/components/OfficeScene/diegetic/spring";
import type { Frame, WorldContext } from "../../scene/feature";
import { hinge, marked, meshesNamed, type Thing } from "./nodes";
import type { FrameId } from "./places";

/** How far a frame comes off the wall toward the visitor, metres, and how much of the way it turns to them. */
const OUT = 0.2;
const FACE = 0.85;
/** Stiffness and damping: a heavy frame swings past its place once, then hangs still. */
const PULL = 62;
const DRAG = 10.5;
/** Light paper this close to the drone's lamp burns out: the picture takes this much less light when it is out. */
const SHADE = 0.42;
/** Off its place by this share, a frame has all the light of the open air. */
const LOOSE = 0.15;

const toward = new Vector3();
const place = new Vector3();
const look = new Matrix4();
const facing = new Quaternion();
const sway = new Quaternion();
const UP = new Vector3(0, 1, 0);

/** The mesh with the picture itself: v2 calls its material Art_<id>. */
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

/** One framed picture on a wall: it comes off its hook toward the visitor, and goes back when they are done. */
export class HungFrame implements Thing {
  private readonly picture: Object3D;
  /** Straight out of the wall. */
  private readonly out: Vector3;
  private readonly lift = spring(0);
  /** The picture's own colour; each picture has a material of its own, the black wood is shared. */
  private readonly paper: Color;
  private wanted = 0;

  /** `turn` takes +Z to the way the frame faces. `parts` are all of its meshes, or the one node that holds them. */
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
    // Straight out of the wall for the most part, so that it clears its neighbours.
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

/** A frame over the desk, by the id of its HIT_showcase_ mark in world.glb. */
export class WallFrame extends HungFrame {
  constructor(world: WorldContext, id: FrameId) {
    const { room } = world;
    const { centre, turn } = marked(room, `HIT_showcase_${id}`);
    super(world, room, centre, turn, meshesNamed(room, `S_showcase_HLframe${id.replace("_", "")}_`));
  }
}
