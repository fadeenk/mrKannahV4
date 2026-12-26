import {
  AdditiveBlending,
  BackSide,
  Box3,
  Color,
  CylinderGeometry,
  MathUtils,
  Mesh,
  Vector3,
  type Object3D,
  type Texture,
} from "three";
import { MeshBasicNodeMaterial, MeshStandardNodeMaterial, type Node } from "three/webgpu";
import {
  cameraPosition,
  cameraViewMatrix,
  clamp,
  diffuseColor,
  dot,
  exp,
  float,
  Fn,
  materialEmissive,
  materialMetalness,
  materialRoughness,
  max,
  mix,
  normalWorld,
  positionWorld,
  reflect,
  sin,
  smoothstep,
  texture,
  uniform,
  uv,
  vec3,
  vec4,
} from "three/tsl";
import { depthOfView } from "../../render/depth";
import type { Feature, Frame, MakeFeature, WorldContext } from "../../scene/feature";
import type { Reaction } from "../types";
import { LAMP_AIM, LAMP_AT, LENS, SIGN } from "./layout";
import { libraryOf } from "./library";
import { SignGlow } from "./sign-glow.ts";

type V3 = Node<"vec3">;
type F = Node<"float">;

const WARM = [1, 0.74, 0.46] as const;
const OUTER = MathUtils.degToRad(32);
const INNER = MathUtils.degToRad(17);
const IDLE = 0.4;
const BY_DAY = 0.7;
const ON_THINGS = 1.9;
const IN_AIR = 0.012;
const CLEAR_AIR = [0.35, 1.5] as const;
const SHADE_BY_DAY = 0.5;

const GLASS = [1, 0.035, 0.018] as const;
const LETTERS = [1, 0.66, 0.52] as const;
const RED = [1, 0.075, 0.035] as const;
const SIGN_BURNS = { day: 0.78, night: 0.42 } as const;
const SIGN_THROWS = { day: 0.034, night: 0.011 } as const;
const WAITING = { day: 0.62, night: 0.2 } as const;
const WATCHED = { day: 0.95, night: 0.5 } as const;

const axis = new Vector3(...LAMP_AIM).sub(new Vector3(...LAMP_AT));
const reach = axis.length() - LENS.ahead;
axis.normalize();
const lens = new Vector3(...LAMP_AT).addScaledVector(axis, LENS.ahead);

const signLine = {
  x: SIGN.at[0] - 0.03,
  y: SIGN.at[1],
  from: SIGN.at[2] - SIGN.width * 0.4,
  to: SIGN.at[2] + SIGN.width * 0.4,
};

class StageLight implements Feature {
  private readonly power = uniform(0);
  private readonly added = uniform(0);
  private readonly sign = uniform(0);
  private readonly screen = uniform(0);
  private readonly dial = uniform(1);
  private readonly tubes = new SignGlow();
  private readonly beam: Mesh;
  private drawn = false;
  private baked = false;
  private filming = false;
  private raised = false;
  private tuned = false;
  private seen = -1;

  constructor(
    private readonly world: WorldContext,
    root: Object3D,
  ) {
    const lantern = this.lantern();
    const shade = mix(vec3(SHADE_BY_DAY), materialEmissive, world.levels.night);
    const near = new Box3(new Vector3(3.2, 0, -1.4), new Vector3(4.5, 2.45, 0));
    const box = new Box3();
    root.traverse((o) => {
      if (!(o instanceof Mesh) || !(o.material instanceof MeshStandardNodeMaterial)) return;
      for (let up: Object3D | null = o; up; up = up.parent) if (up.userData.lm) this.baked = true;
      if (this.shine(o.material, shade)) return;
      if (box.setFromObject(o).intersectsBox(near) && !o.material.emissiveNode) {
        o.material.emissiveNode = lantern;
        o.material.needsUpdate = true;
      }
    });
    this.beam = this.makeBeam();
    this.beam.frustumCulled = false;
    this.beam.onAfterRender = (_renderer, _scene, camera) => {
      if (camera !== world.camera) return;
      this.drawn = this.beam.frustumCulled = true;
    };
    root.add(this.beam);
  }

  private shine(m: MeshStandardNodeMaterial, shade: V3): boolean {
    if (m.name.startsWith("LampStage")) m.emissiveNode = vec3(...WARM).mul(this.power.mul(6).add(0.05));
    else if (/^Lamp(Opal|Strip)/.test(m.name)) m.emissiveNode = shade;
    else if (m.name.startsWith("LampTally")) m.emissiveNode = vec3(...RED).mul(this.sign.mul(5));
    else if (m.name.startsWith("Art_OnAirScreen") && m.map) {
      m.color = new Color(0.02, 0.02, 0.02);
      m.emissiveNode = texture(m.map).rgb.mul(this.screen);
    } else if (m.name.startsWith("Art_OnAir") && m.map) m.emissiveNode = this.glass(m.map);
    else if (m.name.startsWith("Art_RadioDial") && m.map)
      m.emissiveNode = texture(m.map).rgb.mul(vec3(1, 0.72, 0.42)).mul(this.dial);
    else return false;
    m.needsUpdate = true;
    return true;
  }

  private glass(map: Texture): V3 {
    const letters = smoothstep(0.05, 0.4, texture(map).b);
    const across = uv().x;
    const tube = (at: number): F => exp(across.sub(at).div(0.2).pow2().negate());
    const spread = clamp(tube(0.27).add(tube(0.73)), 0, 1).mul(0.55).add(0.45);
    const lit = mix(vec3(...GLASS).mul(0.85), vec3(...LETTERS).mul(2.6), letters).mul(spread);
    const strength = mix(float(SIGN_BURNS.day), SIGN_BURNS.night, this.world.levels.night).mul(this.sign);
    return lit.mul(strength).add(letters.mul(0.008));
  }

  private red(): V3 {
    const { x, y, from, to } = signLine;
    const away = vec3(x, y, clamp(positionWorld.z, from, to)).sub(positionWorld).toVar();
    const d2 = dot(away, away).toVar();
    const facing = max(dot(normalWorld, away).div(max(d2, 1e-6).sqrt()).add(0.25), 0).div(1.25);
    const strength = mix(float(SIGN_THROWS.day), SIGN_THROWS.night, this.world.levels.night).mul(this.sign);
    return vec3(...RED).mul(diffuseColor.rgb).mul(facing.div(d2.add(0.006))).mul(strength);
  }

  private lantern(): V3 {
    return Fn(() => {
      const to = uniform(lens).sub(positionWorld).toVar();
      const d2 = dot(to, to).toVar();
      const dir = to.div(d2.sqrt()).toVar();
      const cone = smoothstep(Math.cos(OUTER), Math.cos(INNER), dot(dir.negate(), uniform(axis))).toVar();
      const facing = max(dot(normalWorld, dir), 0);
      const from = cameraPosition.sub(positionWorld).normalize();
      const mirrored = max(dot(reflect(from.negate(), normalWorld), dir), 0);
      const metal = materialMetalness;
      const rough = materialRoughness;
      const spread = mix(float(140), float(9), clamp(rough, 0, 1));
      const shine = mirrored.pow(spread).mul(mix(float(0.04), float(1.6), metal)).mul(float(1.05).sub(rough));
      const matte = diffuseColor.rgb.mul(facing);
      const glossy = mix(vec3(1), diffuseColor.rgb, metal).mul(shine);
      const warm = vec3(...WARM).mul(matte.add(glossy)).mul(cone.div(d2)).mul(this.added.mul(ON_THINGS));
      return warm.add(this.red()).add(materialEmissive);
    })();
  }

  private makeBeam(): Mesh {
    const from = uniform(lens);
    const along = uniform(axis);
    const eye = cameraPosition;
    const ray = positionWorld.sub(eye).normalize();
    const w = eye.sub(from);
    const b = dot(ray, along);
    const flat = max(float(1).sub(b.mul(b)), 0.004);
    const s = clamp(dot(w, along).sub(dot(w, ray).mul(b)).div(flat), 0, reach);
    const t = max(dot(from.add(along.mul(s)).sub(eye), ray), 0.02);
    const at = eye.add(ray.mul(t));

    const m = new MeshBasicNodeMaterial();
    m.name = "stage beam";
    m.transparent = true;
    m.blending = AdditiveBlending;
    m.depthWrite = false;
    m.side = BackSide;
    m.depthNode = depthOfView(cameraViewMatrix.mul(vec4(at, 1)).z);
    m.colorNode = Fn(() => {
      const width = s.mul(Math.tan(OUTER) * 0.72).add(LENS.radius * 0.8).toVar();
      const off = at.sub(from.add(along.mul(s))).length();
      const across = exp(off.div(width).pow2().negate());
      const ends = smoothstep(0, 0.05, s).mul(smoothstep(reach, reach * 0.62, s).mul(0.85).add(0.15));
      const time = this.world.levels.time;
      const drift = this.haze(at, time);
      const through = float(1).div(flat.sqrt()).min(3.2);
      const light = across.mul(ends).mul(through).mul(smoothstep(...CLEAR_AIR, t)).div(width.add(0.05));
      return vec3(...WARM).mul(light.mul(drift).mul(this.power).mul(IN_AIR));
    })();
    const end = LENS.radius * 1.6 + reach * Math.tan(OUTER) * 1.7;
    const mesh = new Mesh(new CylinderGeometry(LENS.radius * 1.6, end, reach, 28, 1, false), m);
    mesh.name = "stage beam";
    mesh.position.copy(lens).addScaledVector(axis, reach / 2);
    mesh.quaternion.setFromUnitVectors(new Vector3(0, -1, 0), axis);
    mesh.renderOrder = 5;
    return mesh;
  }

  private haze(at: V3, time: Node): F {
    const t = float(time as F).mul(0.16);
    const a = sin(at.x.mul(7.1).add(t).add(sin(at.y.mul(5.3).sub(t.mul(1.7)))));
    const b = sin(at.y.mul(8.7).add(t.mul(1.3)).add(sin(at.z.mul(9.1).add(t))));
    return a.mul(b).mul(0.3).add(1);
  }

  video(): Reaction {
    return {
      use: () => (this.filming = true),
      close: () => (this.filming = false),
      update: (frame) => this.update(frame),
    };
  }

  radio(): Reaction {
    return {
      use: () => (this.tuned = true),
      close: () => (this.tuned = false),
      update: (frame) => this.update(frame),
    };
  }

  switch(): Reaction {
    return {
      use: () => (this.raised = !this.raised),
      update: (frame) => this.update(frame),
    };
  }

  update({ dt, time, night, calm }: Frame): void {
    if (time === this.seen) return;
    this.seen = time;
    const wanted = this.raised ? MathUtils.lerp(BY_DAY, 1, night) : IDLE * night;
    const settle = (from: number, to: number, speed: number): number => (calm ? to : MathUtils.damp(from, to, speed, dt));
    const power = settle(this.power.value, wanted, wanted > this.power.value ? 5.5 : 3);
    this.power.value = power < 0.002 && wanted === 0 ? 0 : power;
    this.added.value = this.baked ? Math.max(0, this.power.value - IDLE * night) : this.power.value;
    this.sign.value = this.tubes.step(dt, this.filming, calm);
    const still = this.filming ? WATCHED : WAITING;
    this.screen.value = settle(this.screen.value, MathUtils.lerp(still.day, still.night, night), 6);
    this.dial.value = settle(this.dial.value, (this.tuned ? 1.5 : 0.35) * MathUtils.lerp(1, 0.75, night), 6);
    this.beam.visible = this.power.value > 0 || !this.drawn;
  }

  dispose(): void {
    this.beam.removeFromParent();
    this.beam.geometry.dispose();
    (this.beam.material as MeshBasicNodeMaterial).dispose();
  }
}

const stages = new WeakMap<WorldContext, Promise<StageLight>>();

export function stageOf(world: WorldContext): Promise<StageLight> {
  const known = stages.get(world);
  if (known) return known;
  const made = world.part("back").then((root) => new StageLight(world, root));
  stages.set(world, made);
  return made;
}

const make: MakeFeature = async (world) => {
  const [stage] = await Promise.all([stageOf(world), libraryOf(world)]);
  return stage;
};

export default make;
