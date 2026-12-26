import { Group, MathUtils, Mesh, PlaneGeometry, Quaternion, Vector3 } from "three";
import { MeshBasicNodeMaterial, type MeshStandardNodeMaterial, type Node } from "three/webgpu";
import { cameraPosition, clamp, dot, mix, modelPosition, normalWorld, positionWorld, smoothstep, uniform, vec3 } from "three/tsl";
import { rollOut, type Roll } from "../../hunt/door.ts";
import { Orbs } from "../../hunt/orbs";
import { DOOR_STARS, ORB_RADIUS } from "../../hunt/places.ts";
import { tumble } from "../../hunt/tumble.ts";
import type { WorldContext } from "../../scene/feature";
import { DOOR, LAMP } from "./tiny-door-plan.ts";

/** Glow of the ball on its way out, as the hunt gives it (hunt/index.ts). */
const GLOW = 0.5;
/** The axis about which the ball rolls out, across its way. */
const AXIS = new Vector3(1, 0, 0.15).normalize();
const SLANT = Math.hypot(1, 0.15);
/** Half the side of the square that carries the shadow. */
const SHADOW = 0.075;

const rolled = new Quaternion();
const spot = new Vector3();
const lamp = vec3(...LAMP);

/** The ball that the robot pushes over the sill. There the hunt takes it over, and rolls it on. */
export class Gift {
  readonly root = new Group();
  private readonly orbs: Orbs;
  private readonly ground: Mesh<PlaneGeometry, MeshBasicNodeMaterial>;
  private readonly shine = uniform(1);
  private readonly dark = uniform(1);
  /** Seconds since the hunt took the ball. */
  private gone = -1;

  /** Gives null when something blocks the way out: then the hunt lays the ball on the deck, and there is none to push. */
  static make(world: WorldContext): Gift | null {
    const roll = rollOut(world.solids.forBall);
    return roll && new Gift(world, roll);
  }

  private constructor(
    { surfaces, levels }: WorldContext,
    private readonly roll: Roll,
  ) {
    this.orbs = new Orbs(surfaces, levels);
    const glass = this.orbs.mesh.material as MeshStandardNodeMaterial;
    // The lamp of the little room shines in it, and is gone from it where the hunt's own ball takes over.
    const [toLamp, seen] = [lamp.sub(positionWorld).normalize(), positionWorld.sub(cameraPosition).normalize()];
    const bright = clamp(dot(seen.reflect(normalWorld), toLamp), 1e-4, 1).pow(160).mul(2.2);
    const side = clamp(dot(normalWorld, toLamp), 0, 1).mul(0.16);
    // Near the floor it is darker below.
    const below = smoothstep(-1.1, 0.25, normalWorld.y).mul(0.6).add(0.4);
    const own = vec3(glass.emissiveNode as Node<"vec3">).mul(mix(1, below, this.shine));
    glass.emissiveNode = own.add(vec3(1, 0.62, 0.26).mul(bright.add(side)).mul(this.shine));
    this.ground = this.shadow();
    this.root.add(this.orbs.mesh, this.ground);
  }

  /** What the ball hides from the floor: the room around it, and the lamp. */
  private shadow(): Mesh<PlaneGeometry, MeshBasicNodeMaterial> {
    const m = new MeshBasicNodeMaterial();
    m.name = "TinyBallGround";
    const middle = modelPosition.add(vec3(0, ORB_RADIUS, 0));
    const flat = positionWorld.sub(modelPosition).xz.div(ORB_RADIUS);
    const room = dot(flat, flat).add(1).pow(-1.3).mul(0.94);
    const [way, to] = [lamp.sub(positionWorld), middle.sub(positionWorld)];
    const past = way.mul(dot(to, way).div(dot(way, way))).sub(to).length().div(ORB_RADIUS);
    const beam = smoothstep(1.12, 0.8, past).mul(0.55);
    // It ends with the step, because the deck lies lower.
    const ends = smoothstep(SHADOW / ORB_RADIUS, (SHADOW * 0.75) / ORB_RADIUS, flat.length()).mul(smoothstep(DOOR.edge, DOOR.edge - 0.008, positionWorld.z));
    m.colorNode = vec3(0);
    m.opacityNode = room.oneMinus().mul(beam.oneMinus()).oneMinus().mul(ends).mul(this.dark);
    m.transparent = true;
    m.depthWrite = false;
    const mesh = new Mesh(new PlaneGeometry(SHADOW * 2, SHADOW * 2).rotateX(-Math.PI / 2), m);
    mesh.name = "TinyBallGround";
    return mesh;
  }

  /** The robot still has it. */
  get waits(): boolean {
    return this.gone < 0;
  }

  /** `leaves` when the hunt takes it. It still shows in that one picture, because the hunt may have drawn before. */
  update(dt: number, at: { x: number; z: number } | null, leaves: boolean): void {
    const { orbs, ground } = this;
    if (this.gone >= 0) {
      orbs.mesh.visible = false;
      this.gone += dt;
      this.roll.at(this.gone, spot, rolled);
      ground.visible = spot.z < DOOR.edge;
      this.lay(spot.x, spot.z);
      return;
    }
    if (leaves) this.gone = 0;
    if (!at) return;
    this.lay(at.x, at.z);
    this.shine.value = 1 - MathUtils.smoothstep(at.z, 0.115, 0.156);
    const i = DOOR_STARS - 1;
    orbs.at[i].set(at.x, DOOR.sill + ORB_RADIUS, at.z, ORB_RADIUS);
    rolled.setFromAxisAngle(AXIS, ((at.z - DOOR.edge) * SLANT) / ORB_RADIUS);
    orbs.face[i].set(0, 0, 1, DOOR_STARS);
    orbs.shine[i].set(GLOW, 0.4, tumble(orbs.face[i], rolled, 0), 0);
  }

  private lay(x: number, z: number): void {
    this.ground.position.set(x, DOOR.sill + 0.0007, z);
    this.dark.value = 1 - MathUtils.smoothstep(z, 0.2, DOOR.edge);
  }

  dispose(): void {
    this.orbs.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
  }
}
