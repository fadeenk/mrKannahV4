import {
  AdditiveBlending,
  CustomBlending,
  MathUtils,
  Mesh,
  OneFactor,
  OneMinusSrcAlphaFactor,
  PlaneGeometry,
  Quaternion,
  Vector3,
  type Material,
  type Object3D,
} from "three";
import { MeshBasicNodeMaterial } from "three/webgpu";
import {
  abs,
  clamp,
  dot,
  exp,
  float,
  Fn,
  materialEmissive,
  mix,
  mx_noise_float,
  normalView,
  normalWorld,
  positionViewDirection,
  smoothstep,
  uniform,
  uv,
  vec3,
  vec4,
} from "three/tsl";
import { spring, stepSpring } from "@site/src/components/OfficeScene/diegetic/spring";
import type { ProbeLitSurface } from "../../render/surfaces";
import type { Frame, WorldContext } from "../../scene/feature";
import { free, meshesNamed, need, type Thing } from "./nodes";

/** How far the ball rises off its stand, metres. */
const RISE = 0.055;
/** Its slow turn at rest, and the turn while it is powered up, rad/s. */
const IDLE_TURN = 0.22;
const FULL_TURN = 1.4;
const HOLD = 3.6;
const HOLD_CALM = 1.4;
/** Glow at rest: none by day, a little by night. */
const REST_GLOW = 0.42;
/** Size of the card that the aura is drawn on, and how far its middle is above the ball. */
const AURA = { width: 0.26, height: 0.36, up: 0.075 };
/** Top of the riser under the ball. */
const RISER = 0.5553;

const UP = new Vector3(0, 1, 0);
const spun = new Quaternion();

/** The four-star Dragon Ball: amber glass with its stars inside. Used, it rises, spins and burns in its aura. */
export class DragonBall implements Thing {
  private readonly node: Object3D;
  private readonly rest = new Vector3();
  private readonly restTurn = new Quaternion();
  private readonly glass: ProbeLitSurface;
  private readonly bare: { mesh: Mesh; material: Material }[] = [];
  private readonly aura: Mesh;
  private readonly pool: Mesh;
  private readonly glow = uniform(0);
  private readonly burn = uniform(0);
  private readonly day = uniform(0);
  /** Seconds since the ball was powered up, for the ring that runs out over the wood. */
  private readonly since = uniform(99);
  /** Runs the flames; it stands still for visitors who asked for less motion. */
  private readonly clock = uniform(0);
  private readonly lift = spring(0);
  private held = 0;
  private angle = 0;
  private speed = IDLE_TURN;

  constructor(private readonly world: WorldContext) {
    const { room, scene, surfaces } = world;
    this.node = need(room, "DYN_dragonball");
    this.rest.copy(this.node.position);
    this.restTurn.copy(this.node.quaternion);
    this.glass = surfaces.live();
    this.dress();

    const flame = new MeshBasicNodeMaterial();
    flame.name = "DragonBallAura";
    flame.transparent = true;
    // Light on top of the view by night. By day it also covers the bright wall behind it, or it would not show.
    flame.blending = CustomBlending;
    flame.blendSrc = OneFactor;
    flame.blendDst = OneMinusSrcAlphaFactor;
    flame.depthWrite = false;
    flame.colorNode = Fn(() => {
      // Metres from the middle of the ball.
      const p = uv().sub(0.5).mul(vec3(AURA.width, AURA.height, 0).xy).add(vec3(0, AURA.up, 0).xy).toVar();
      const r = p.length().toVar();
      const halo = exp(r.mul(r).mul(-420)).mul(0.62).mul(this.glow);

      const t = this.clock;
      const flow = mx_noise_float(vec3(p.x.mul(34), p.y.mul(17).sub(t.mul(2.6)), t.mul(0.7))).toVar();
      const fine = mx_noise_float(vec3(p.x.mul(88), p.y.mul(38).sub(t.mul(5.2)), t.mul(1.3).add(7)));
      const rise = clamp(p.y.add(0.045).div(0.24), 0, 1).toVar();
      // A teardrop of light: as wide as the ball at its foot, drawn out to a point above it.
      const wide = mix(float(0.05), float(0.004), rise.pow(0.8)).mul(smoothstep(-0.052, -0.012, p.y)).toVar();
      const foot = smoothstep(-0.042, -0.016, p.y);
      const side = abs(p.x.add(flow.mul(0.013).mul(rise.add(0.25)))).div(wide.add(0.0015)).toVar();
      const body = smoothstep(1.35, 0.35, side.add(fine.mul(0.35))).mul(foot).mul(smoothstep(1, 0.35, rise.add(flow.mul(0.22))));
      const tongues = body.mul(smoothstep(0.1, 0.75, side).mul(0.75).add(0.25)).mul(fine.mul(0.5).add(0.85));
      const fire = mix(vec3(1, 0.2, 0.012), vec3(1, 0.62, 0.16), clamp(tongues.mul(1.25).sub(rise.mul(0.45)), 0, 1));
      const light = fire.mul(tongues).mul(this.burn).mul(1.5).add(vec3(1, 0.32, 0.04).mul(halo));
      return vec4(light, clamp(tongues.mul(this.burn).mul(1.2), 0, 1).mul(this.day).mul(0.85));
    })();
    this.aura = new Mesh(new PlaneGeometry(AURA.width, AURA.height), flame);
    this.aura.name = "DragonBallAura";
    this.aura.renderOrder = 5;

    const light = new MeshBasicNodeMaterial();
    light.name = "DragonBallPool";
    light.transparent = true;
    light.blending = AdditiveBlending;
    light.depthWrite = false;
    light.colorNode = Fn(() => {
      const r = uv().sub(0.5).length().mul(0.19).toVar();
      const edge = smoothstep(0.092, 0.06, r);
      const near = exp(r.mul(r).mul(-650)).mul(0.3).mul(this.glow);
      const front = this.since.mul(0.17);
      const ring = smoothstep(0.011, 0, abs(r.sub(front))).mul(exp(this.since.mul(-3.4))).mul(1.6);
      return vec3(1, 0.36, 0.05).mul(near.add(ring).mul(edge));
    })();
    this.pool = new Mesh(new PlaneGeometry(0.19, 0.19).rotateX(-Math.PI / 2), light);
    this.pool.name = "DragonBallPool";
    this.pool.position.set(this.rest.x, RISER, this.rest.z);
    this.pool.renderOrder = 4;
    scene.add(this.aura, this.pool);
  }

  /** The file's amber is an opaque skin around the stars; this one lets them show, as the glass in /office does. */
  private dress(): void {
    const { glass } = this;
    glass.name = "DragonBallGlass";
    glass.color.setRGB(0.8, 0.15, 0.003);
    glass.roughness = 0.05;
    glass.transparent = true;
    glass.emissive.setRGB(1, 0.2, 0.004);
    glass.emissiveIntensity = 0;
    const facing = clamp(dot(normalView, positionViewDirection), 0, 1);
    const rim = float(1).sub(facing).pow(2.4);
    // Light gathers in the lower half of a glass ball.
    const gathered = smoothstep(0.75, -0.9, normalWorld.y).mul(0.85).add(0.4);
    glass.emissiveNode = vec3(materialEmissive).mul(gathered);
    glass.opacityNode = mix(float(0.74), float(0.97), rim);
    for (const mesh of meshesNamed(this.world.room, "DYN_dragonball")) {
      const material = mesh.material as ProbeLitSurface;
      this.bare.push({ mesh, material });
      if (material.name.includes("Amber")) {
        mesh.material = glass;
        mesh.renderOrder = 3;
      } else {
        material.color.setRGB(0.16, 0.001, 0.001);
        material.emissive.setRGB(0.3, 0.001, 0.001);
        material.emissiveIntensity = 0.2;
      }
    }
  }

  use(): void {
    this.held = HOLD;
    this.since.value = 0;
  }

  update({ dt, time, night, calm }: Frame): void {
    const { node, glass, aura } = this;
    if (calm) this.held = Math.min(this.held, HOLD_CALM);
    const on = this.held > 0;
    this.held = Math.max(0, this.held - dt);
    this.since.value = calm ? 99 : this.since.value + dt;
    if (!calm) this.clock.value += dt;

    const up = stepSpring(this.lift, on && !calm ? 1 : 0, dt, on ? 40 : 26, on ? 9 : 9.5, calm);
    this.burn.value = MathUtils.damp(this.burn.value, on ? 1 : 0, on ? 7 : 2.6, dt);
    if (this.burn.value < 0.003 && !on) this.burn.value = 0;
    this.day.value = 1 - night;
    const pulse = on && !calm ? 0.9 + 0.1 * Math.sin(time * 5.4) : 1;
    this.glow.value = Math.max(night * REST_GLOW, this.burn.value * pulse);

    this.speed = MathUtils.damp(this.speed, calm ? 0 : on ? FULL_TURN : IDLE_TURN, on ? 5 : 1.6, dt);
    if (!calm) this.angle = (this.angle + this.speed * dt) % (Math.PI * 2);
    node.position.copy(this.rest);
    node.position.y += RISE * up + (calm ? 0 : Math.sin(time * 2.2) * 0.004 * up);
    node.quaternion.copy(spun.setFromAxisAngle(UP, this.angle)).multiply(this.restTurn);

    glass.emissiveIntensity = this.glow.value * 0.6 + this.burn.value * 0.45;
    node.getWorldPosition(aura.position).y += AURA.up;
    const { x, z } = this.world.camera.position;
    aura.rotation.y = Math.atan2(x - aura.position.x, z - aura.position.z);
    aura.visible = this.pool.visible = this.glow.value > 0.004;
  }

  dispose(): void {
    for (const { mesh, material } of this.bare) mesh.material = material;
    this.glass.dispose();
    free(this.aura);
    free(this.pool);
  }
}
