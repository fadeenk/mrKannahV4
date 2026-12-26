import { AdditiveBlending, CircleGeometry, Color, DoubleSide, Group, MathUtils, Mesh, type Object3D, type Vector3 } from "three";
import { MeshBasicNodeMaterial, type MeshStandardMaterial, type Node } from "three/webgpu";
import {
  attribute,
  clamp,
  float,
  Fn,
  max,
  mix,
  normalWorld,
  positionLocal,
  sin,
  smoothstep,
  step,
  uniform,
  uv,
  vec3,
  vec4,
} from "three/tsl";
import type { Drone } from "../sim/drone.ts";
import type { Levels } from "../render/levels";
import type { ProbeLitSurface, Surfaces } from "../render/surfaces";
import { coat, LIFT, spreading } from "./drone-coat";

const ROTOR_RADIUS = 0.0238;
/** The blades turn far faster than the screen can show; this slower turn reads as motion and does not flicker. */
const SHOWN_SPIN = 21;

type Look = Partial<
  Pick<ProbeLitSurface, "roughness" | "metalness" | "clearcoat" | "clearcoatRoughness" | "transparent" | "opacity">
> & { color: readonly [number, number, number] };

/** The blades show as a smear in the air, and as blades while they stand still. */
const BLADES = { turning: 0.32, still: 0.94 } as const;

const LOOKS: Record<string, Look> = {
  DroneShell: { color: [0.8, 0.8, 0.78], roughness: 0.36, clearcoat: 0.6, clearcoatRoughness: 0.08 },
  DroneBlack: { color: [0.012, 0.013, 0.014], roughness: 0.34, clearcoat: 0.4, clearcoatRoughness: 0.1 },
  DroneVisor: { color: [0.004, 0.005, 0.006], roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04 },
  DroneSteel: { color: [0.72, 0.73, 0.75], roughness: 0.24, metalness: 1 },
  DroneBlade: { color: [0.7, 0.76, 0.75], roughness: 0.35, transparent: true, opacity: BLADES.turning },
};

/** A dark colour lifts itself at least this much, so that the drone never sinks into the dark shelf. */
const LEAST_LIFT = 0.012;
/** Share of the headlight's glare that a visitor gets who looks at the drone from the front. */
const LENS_WATCHED = 0.16;
/** Light of the pad's ring on the shell above it. Chosen by eye. */
const FROM_RING = 0.55;
/** The line on the edge with a charge: times its usual light, where the charge is and where it is spent. */
const CHARGED_EDGE = 1.05;
const SPENT_EDGE = 0.22;
/** How fast the drone stops to bob when it is guided, 1/s. */
const STEADY = 5;

/** The drone the visitor sees: the model, its turning rotors, its lights, and where its lamp points. */
export class DroneView {
  readonly root = new Group();
  private readonly body = new Group();
  private readonly rotors: { node: Object3D; spin: number }[] = [];
  private readonly lamp: Object3D;
  private readonly power = uniform(0.4);
  private readonly blur = uniform(0);
  /** The lens of the headlight looks at the visitor: less than 1 keeps it from hiding the drone. */
  private readonly lens = uniform(1);
  private readonly disc: MeshBasicNodeMaterial;
  private readonly blades: { opacity: number }[] = [];
  private turn = 0;
  private hover = 0;
  /** How much it bobs in the air, 0 to 1. */
  private bob = 1;

  constructor(model: Object3D, surfaces: Surfaces, levels: Levels) {
    this.root.name = "Drone";
    this.root.add(this.body);
    this.body.add(model);
    const lamp = model.getObjectByName("LAMP");
    if (!lamp) throw new Error("drone.glb has no LAMP node");
    this.lamp = lamp;
    this.disc = this.blurMaterial(levels);

    const made = new Map<string, ProbeLitSurface>();
    const mint = levels.mint.mul(this.power.mul(3.2).add(3.4)).add(levels.mint.mul(levels.goal.mul(9)));
    // One material has the headlight in the nose, which has a switch, and the light in the tail, which has none.
    const warm = levels.lampColor.mul(16).mul(this.power.mul(0.5).add(0.7)).mul(levels.lampOn).mul(this.lens);
    const lights = mix(warm, mint, step(0, positionLocal.z));
    const shell = this.shell(levels);
    model.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const source = o.material as MeshStandardMaterial;
      let m = made.get(source.name);
      if (!m) {
        if (source.name === "DroneGlass") m = surfaces.forGlass(source);
        else {
          m = surfaces.live();
          const look = LOOKS[source.name] ?? { color: [0.02, 0.02, 0.02] as const };
          const { color, ...rest } = look;
          Object.assign(m, rest);
          m.color = new Color(...color);
          m.vertexColors = source.name === "DroneShell" || source.name === "DroneBlack" || source.name === "DroneSteel";
          m.name = source.name;
          if (source.name === "DroneShell") {
            m.colorNode = shell.color;
            m.emissiveNode = shell.glow;
          }
          if (source.name === "DroneBlade") this.blades.push(m);
          if (source.name === "DroneMint") m.emissiveNode = mint.mul(this.edge(levels));
          if (source.name === "DroneLamp") m.emissiveNode = lights;
          if (look.transparent) {
            m.side = DoubleSide;
            m.depthWrite = false;
          }
        }
        made.set(source.name, m);
      }
      if (!o.geometry.getAttribute("color")) m.vertexColors = false;
      o.material = m;
      o.castShadow = false;
    });
    model.traverse((o) => {
      if (!o.name.startsWith("ROTOR_") || o instanceof Mesh) return;
      if (o.userData.spin === undefined) return;
      this.rotors.push({ node: o, spin: Number(o.userData.spin) });
      const disc = new Mesh(new CircleGeometry(ROTOR_RADIUS, 40).rotateX(-Math.PI / 2), this.disc);
      disc.position.copy(o.position).y += 0.0012;
      disc.renderOrder = 8;
      o.parent?.add(disc);
    });
    if (this.rotors.length !== 4) throw new Error(`drone.glb has ${this.rotors.length} rotors, expected 4`);
  }

  /** The paint, and the light it gives off. */
  private shell(levels: Levels): { color: Node<"vec3">; glow: Node<"vec3"> } {
    const { done, burn } = spreading();
    const color = mix(vec3(coat.before), vec3(coat.now), done);
    const lift = max(color.mul(LIFT), vec3(LEAST_LIFT)).mul(attribute<"vec4">("color", "vec4").r);
    const below = clamp(normalWorld.y.mul(-0.75).add(0.35), 0, 1);
    const under = levels.mint.mul(color.mul(0.9).add(0.1)).mul(below).mul(coat.under).mul(FROM_RING);
    return { color, glow: lift.add(vec3(coat.now).mul(burn)).add(under) };
  }

  /** The line on the edge. With a charge it is a gauge: a bright arc around the tail, which grows short. */
  private edge(levels: Levels): Node<"float"> {
    const from = positionLocal.x.atan(positionLocal.z).abs().div(Math.PI);
    const full = smoothstep(coat.left.mul(1.06).sub(0.05), coat.left.mul(1.06), from).oneMinus();
    const run = sin(from.mul(16).add(levels.time.mul(9))).mul(0.5).add(0.5);
    const lit = mix(float(1), run.mul(run).mul(0.9).add(0.65), coat.runs).mul(CHARGED_EDGE);
    return mix(float(1), mix(float(SPENT_EDGE), lit, full), coat.charge);
  }

  /** The smear of fast blades: faint, brighter toward the tip, with the drone's own lights in it. */
  private blurMaterial(levels: Levels): MeshBasicNodeMaterial {
    const m = new MeshBasicNodeMaterial();
    m.name = "RotorBlur";
    m.fragmentNode = Fn(() => {
      const p = uv().sub(0.5).mul(2);
      const r = p.length();
      const ring = smoothstep(0.16, 0.5, r).mul(smoothstep(1, 0.95, r));
      const tip = smoothstep(0.84, 0.95, r).mul(smoothstep(1, 0.965, r));
      const angle = p.y.atan(p.x);
      const streak = sin(angle.mul(5).add(levels.time.mul(17))).mul(0.5).add(0.5);
      const light = vec3(0.05, 0.056, 0.06).add(levels.mint.mul(coat.charge.mul(0.16).add(0.05)));
      return vec4(light.mul(ring.mul(streak.mul(0.5).add(0.5)).add(tip.mul(0.9))).mul(this.blur), 1);
    })();
    m.transparent = true;
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    m.side = DoubleSide;
    return m;
  }

  update(drone: Drone, delta: number, shown: number, calm: boolean): void {
    // Here and not in a feature: every feature reads the camera, to find what the visitor points at.
    drone.watch?.(delta);
    this.hover += delta;
    this.root.position.copy(drone.position);
    this.bob = MathUtils.damp(this.bob, drone.guide ? 0 : 1, STEADY, delta);
    if (!calm) this.root.position.y += Math.sin(this.hover * 1.9) * 0.0022 * this.bob;
    this.root.rotation.set(0, drone.yaw, 0);
    // The body turns its nose a little toward where the pilot looks, on top of the lean of the flight.
    this.body.rotation.set(drone.pitch * 0.45 - drone.leanForward, 0, -drone.leanRight, "YXZ");
    this.turn += delta * SHOWN_SPIN * (0.7 + drone.effort * 0.6) * drone.rotors;
    for (const r of this.rotors) r.node.rotation.y = this.turn * r.spin;
    for (const m of this.blades)
      m.opacity = MathUtils.lerp(BLADES.still, BLADES.turning, MathUtils.smoothstep(drone.rotors, 0, 0.35));
    this.power.value = drone.effort;
    this.lens.value = MathUtils.damp(this.lens.value, drone.watch ? LENS_WATCHED : 1, STEADY, delta);
    this.blur.value = (0.55 + drone.effort * 0.7) * drone.rotors;
    this.root.visible = shown > 0.02 || drone.watch !== null;
    this.root.updateMatrixWorld(true);
  }

  /** Where the lamp sits, in the world. */
  lampPosition(out: Vector3): Vector3 {
    return this.lamp.getWorldPosition(out);
  }

  dispose(): void {
    this.disc.dispose();
    this.root.traverse((o) => {
      if (o instanceof Mesh) o.geometry.dispose();
    });
  }
}
