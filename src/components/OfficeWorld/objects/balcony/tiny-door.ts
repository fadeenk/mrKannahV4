import { CircleGeometry, Group, MathUtils, Mesh, SpotLight, Vector3, type Material, type Object3D } from "three";
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial } from "three/webgpu";
import { uniform, uv, vec3 } from "three/tsl";
import { doorBall } from "../../hunt/door.ts";
import { weatherOf } from "../../outside/weather";
import type { Levels } from "../../render/levels";
import type { Frame, WorldContext } from "../../scene/feature";
import type { Reaction } from "../types";
import { DoorEye } from "./tiny-door-eye";
import { doorLight, leafEnds } from "./tiny-door-light.ts";
import { DOOR, Visit, WIDE, type Scene } from "./tiny-door-plan.ts";
import { Gift } from "./tiny-gift";
import { TinyRobot } from "./tiny-robot";
import { makeTinyRoom } from "./tiny-room";
import { TinySurface } from "./tiny-surface";

const POWER = { day: 0.62, night: 0.2 } as const;
const OUTSIDE = { day: 5, night: 2.6 } as const;
const WINDOW = { high: 0.1, z: 0.2014, radius: 0.0084, day: 0.42, night: 0.5 } as const;
const DOORWAY = new Vector3(DOOR.x, DOOR.sill, DOOR.lip);
const NOTICED = 1.1;
const STILL = 0.15;
const SHUTTING = 1.1;
const HALF_OPEN = WIDE / 2;
const HUSHED = 0.1;
const PATIENCE = 30_000;

class Leaf {
  private readonly pivot = new Group();
  private readonly glow = uniform(0);
  private readonly pane: Mesh;
  private readonly paints = new Map<Material, TinySurface>();
  private readonly before: { mesh: Mesh; paint: Material | Material[] }[] = [];
  private readonly parent: Object3D;

  constructor(
    private readonly node: Object3D,
    levels: Levels,
  ) {
    if (!node.parent) throw new Error("the tiny door hangs nowhere");
    this.parent = node.parent;
    node.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardNodeMaterial)) return;
      this.before.push({ mesh: o, paint: o.material });
      if (this.paints.has(o.material)) return;
      const { map, color, roughness, metalness, side } = o.material;
      const paint = Object.assign(new TinySurface(levels, "door"), { map, roughness, metalness, side });
      paint.name = "TinyDoorLeaf";
      paint.outputNode = levels.hint.shown;
      paint.color.copy(color);
      this.paints.set(o.material, paint);
    });
    const light = new MeshBasicNodeMaterial();
    light.name = "TinyDoorWindow";
    const r = uv().sub(0.5).length().mul(2);
    light.colorNode = vec3(1, 0.5, 0.16).mul(this.glow).mul(r.mul(r).mul(-0.55).add(1.25));
    this.pane = new Mesh(new CircleGeometry(WINDOW.radius, 28), light);
    this.pane.name = "TinyDoorWindow";
  }

  copy(): Object3D {
    const copy = this.node.clone();
    copy.traverse((o) => {
      if (o instanceof Mesh) o.material = this.paints.get(o.material as Material) ?? o.material;
    });
    return new Group().add(copy, this.pane);
  }

  hang(): void {
    const { node, parent, pivot, pane } = this;
    pivot.name = "TinyDoorHinge";
    pivot.position.set(DOOR.hingeX, DOOR.sill, DOOR.hingeZ);
    parent.add(pivot);
    pivot.attach(node);
    for (const { mesh, paint } of this.before) mesh.material = this.paints.get(paint as Material) ?? paint;
    pane.position.set(DOOR.x - DOOR.hingeX, WINDOW.high, WINDOW.z - DOOR.hingeZ);
    pivot.add(pane);
  }

  turn(angle: number, light: number): void {
    this.pivot.rotation.y = angle;
    this.glow.value = light;
  }

  dispose(): void {
    const { node, parent, pivot, pane } = this;
    pivot.rotation.y = 0;
    if (node.parent === pivot) parent.attach(node);
    for (const { mesh, paint } of this.before) mesh.material = paint;
    pivot.removeFromParent();
    pane.geometry.dispose();
    (pane.material as Material).dispose();
    for (const paint of this.paints.values()) paint.dispose();
  }
}

const joins = (part: Object3D): Promise<void> =>
  new Promise((resolve, reject) => {
    if (part.parent) resolve();
    part.addEventListener("added", () => resolve());
    window.setTimeout(() => reject(new Error("the balcony never came")), PATIENCE);
  });

class TinyDoor implements Reaction {
  private readonly visit = new Visit();
  private readonly scene: Scene = { moment: "shut", leaf: 0, lamp: 1, robot: { x: 0, z: 0 }, ball: null, waves: false };
  private readonly inside = new Group();
  private readonly eye: DoorEye;
  private eyeWaits = false;
  private calm = false;
  private window = 0;
  private readonly headlight: SpotLight | undefined;

  private constructor(
    private readonly world: WorldContext,
    private readonly leaf: Leaf,
    private readonly room: ReturnType<typeof makeTinyRoom>,
    private readonly robot: TinyRobot,
    private gift: Gift | null,
  ) {
    this.eye = new DoorEye(world.camera, world.solids);
    this.headlight = world.scene.children.find((o) => o instanceof SpotLight);
    this.inside.name = "TinyDoorInside";
    this.inside.add(room.mesh, robot.root);
    if (gift) this.inside.add(gift.root);
  }

  static async make(world: WorldContext): Promise<TinyDoor> {
    const { levels } = world;
    const balcony = await world.part("balcony");
    const node = balcony.getObjectByName("DYN_tinydoor");
    if (!node) throw new Error("balcony.glb has no DYN_tinydoor");
    const leaf = new Leaf(node, levels);
    await joins(balcony);
    const door = new TinyDoor(world, leaf, makeTinyRoom(levels), new TinyRobot(levels), Gift.make(world));
    await world.compile(new Group().add(door.inside, leaf.copy()));
    leaf.hang();
    door.inside.visible = false;
    balcony.add(door.inside);
    return door;
  }

  use(): void {
    const brings = (this.gift?.waits ?? false) && doorBall.read() === "inside";
    const answer = this.visit.knock(brings, this.calm);
    if (answer === "opens") {
      this.world.signals.emit("tinyMoment", "knock");
      this.robot.rest();
      this.eyeWaits = !this.calm;
    }
    if (answer === "again") this.robot.hop();
  }

  update({ dt, time, calm }: Frame): void {
    const { visit, scene, world, leaf, robot, inside } = this;
    const { drone, levels, signals } = world;
    const night = levels.night.value;
    this.calm = calm;
    this.window = MathUtils.damp(this.window, drone.position.distanceTo(DOORWAY) < NOTICED ? 1 : 0, 3, dt);
    const tells = visit.step(dt, calm);
    const { moment, waves, ball, leaf: before } = scene;
    visit.show(scene, drone.position);
    if (!calm && scene.moment !== "leaves" && before < HALF_OPEN && scene.leaf >= HALF_OPEN) signals.emit("tinyMoment", "comes");
    if (ball && !scene.ball) signals.emit("tinyMoment", "gift");
    if (scene.waves && !waves) signals.emit("tinyMoment", "hello");
    if (scene.moment === "leaves" && moment !== "leaves") signals.emit("tinyMoment", "leaves");

    const open = scene.leaf > 0.004;
    const { power, open: wide, outside, from } = doorLight;
    inside.visible = open;
    power.value = open ? MathUtils.lerp(POWER.day, POWER.night, night) : 0;
    outside.value = MathUtils.lerp(OUTSIDE.day, OUTSIDE.night, night);
    wide.value = Math.sin(Math.min(scene.leaf, Math.PI / 2));
    from.value = leafEnds(scene.leaf);
    leaf.turn(scene.leaf, this.window * MathUtils.lerp(WINDOW.day, WINDOW.night, night));
    weatherOf(levels).tinyLamp.value = scene.lamp;
    if (visit.runs) robot.update(dt, time, scene, drone.position, calm);
    this.gift?.update(dt, scene.ball, tells);
    if (open) this.hush(MathUtils.lerp(1, HUSHED, wide.value));
    this.look();
    if (tells) signals.emit("tinyDoor");
  }

  private hush(share: number): void {
    const { levels } = this.world;
    if (this.headlight) this.headlight.intensity *= share;
    levels.lampPower.value *= share;
    levels.bounceLight.value.multiplyScalar(share);
  }

  private look(): void {
    const { eye, scene, visit, world } = this;
    if (this.eyeWaits && world.drone.velocity.length() < STILL) {
      this.eyeWaits = false;
      eye.begin(world.drone);
    }
    const ends = scene.moment === "leaves" && scene.leaf < SHUTTING;
    if (this.calm || ends || !visit.runs) {
      this.eyeWaits = false;
      eye.end();
    }
    if (eye.on) world.drone.watch = this.watch;
    else this.letGo();
  }

  private readonly watch = (dt: number): void => this.eye.update(dt, this.world.drone);

  private letGo(): void {
    const { drone } = this.world;
    if (drone.watch === this.watch) drone.watch = null;
  }

  dispose(): void {
    this.letGo();
    this.inside.removeFromParent();
    this.leaf.dispose();
    this.room.dispose();
    this.robot.dispose();
    this.gift?.dispose();
    this.gift = null;
    doorLight.power.value = doorLight.open.value = 0;
    weatherOf(this.world.levels).tinyLamp.value = 1;
  }
}

export async function knock(world: WorldContext): Promise<Reaction> {
  const door = await TinyDoor.make(world);
  return {
    use: () => door.use(),
    update: (frame) => door.update(frame),
    dispose: () => door.dispose(),
  };
}
