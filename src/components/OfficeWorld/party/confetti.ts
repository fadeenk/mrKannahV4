import { DoubleSide, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry } from "three";
import { Mesh, type Node } from "three/webgpu";
import {
  attribute,
  cameraPosition,
  cameraViewMatrix,
  clamp,
  cos,
  cross,
  exp,
  faceDirection,
  float,
  Fn,
  fract,
  max,
  mix,
  positionGeometry,
  sin,
  smoothstep,
  step,
  uniform,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import { random } from "../outside/random.ts";
import type { Levels } from "../render/levels";
import type { ProbeLitSurface, Surfaces } from "../render/surfaces";
import { ConfettiPlan, FLOATS, SETTLED, SHOT, type Under } from "./confetti-plan.ts";

type F = Node<"float">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** Half the size of a piece, metres. */
const HALF = [0.0075, 0.0135] as const;
/** The pieces lie until this second of the party, and are gone one after another in the time after it. */
const LIES = 42;
const GOES = 14;
/** Metres around the camera that stay free, so that no piece covers the drone. */
const NEAR = [0.32, 0.62] as const;
/** Linear colours, and how much of each is foil. */
const COLORS = [
  [1, 0.6, 0.1, 0.6],
  [1, 0.6, 0.1, 0.6],
  [0.03, 0.66, 0.45, 0],
  [0.92, 0.07, 0.36, 0],
  [0.08, 0.3, 0.92, 0],
  [0.9, 0.9, 0.86, 0],
  [0.86, 0.88, 0.92, 0.5],
] as const;

/** All of the confetti in one draw. The seconds since the start of the party alone say where each piece is. */
export class Confetti {
  readonly mesh: Mesh;
  private readonly plan: ConfettiPlan;
  private readonly age = uniform(0);
  private readonly material: ProbeLitSurface;
  private readonly placed: InstancedBufferAttribute[];
  private ready = false;

  constructor(surfaces: Surfaces, levels: Levels, count: number) {
    this.plan = new ConfettiPlan(count);
    const { lands, falls, starts } = this.plan;
    const flat = new PlaneGeometry(2, 2, 1, 4);
    const geometry = new InstancedBufferGeometry();
    geometry.index = flat.index;
    geometry.setAttribute("position", flat.getAttribute("position"));
    geometry.setAttribute("normal", flat.getAttribute("normal"));
    this.placed = [lands, falls, starts].map((values) => new InstancedBufferAttribute(values, 4));
    for (const [i, name] of ["lands", "falls", "starts"].entries()) geometry.setAttribute(name, this.placed[i]);
    const rnd = random(88);
    const colors = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) colors.set(COLORS[Math.floor(rnd() * COLORS.length)], i * 4);
    geometry.setAttribute("paint", new InstancedBufferAttribute(colors, 4));
    geometry.instanceCount = count;

    this.material = this.makeMaterial(surfaces, levels);
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.name = "Confetti";
    this.mesh.frustumCulled = false;
    this.mesh.receiveShadow = true;
  }

  private makeMaterial(surfaces: Surfaces, levels: Levels): ProbeLitSurface {
    const m = surfaces.live();
    m.name = "Confetti";
    m.side = DoubleSide;
    m.roughness = 0.42;
    const lands = attribute<"vec4">("lands", "vec4") as V4;
    const falls = attribute<"vec4">("falls", "vec4") as V4;
    const starts = attribute<"vec4">("starts", "vec4") as V4;
    const paint = attribute<"vec4">("paint", "vec4") as V4;
    const facing = varying(vec3(0)) as unknown as V3;

    m.positionNode = Fn(() => {
      const [seconds, speed, spin, turn] = [falls.x, falls.y, falls.z, falls.w];
      const own = fract(turn.mul(7.31)).toVar();
      const since = this.age.sub(lands.w).toVar();
      const t = clamp(since, 0, seconds).toVar();
      const left = seconds.sub(t).toVar();
      // heightAt in confetti-plan.ts.
      const rises = starts.w.sub(starts.y).mul(float(1).sub(exp(t.div(-SHOT))));
      const falling = speed.mul(t.sub(float(1).sub(exp(t.div(-FLOATS))).mul(FLOATS)));
      const flown = float(1).sub(exp(t.div(-SHOT * 1.7)));
      // It swings from side to side, and less and less over the place where it lies.
      const swing = smoothstep(0, 0.9, left).mul(smoothstep(0, 0.5, t)).mul(0.055);
      const aside = vec3(sin(left.mul(3.1).add(turn)), 0, cos(left.mul(2.7).add(turn.mul(1.7)))).mul(swing);
      const lies = own.mul(0.0025).add(0.0012);
      const at = vec3(
        mix(starts.x, lands.x, flown),
        max(starts.y.add(rises).sub(falling), lands.y).add(lies),
        mix(starts.z, lands.z, flown),
      )
        .add(aside)
        .toVar();

      // It tumbles about its long side, and lies flat when it lands. A little bend and tilt stay.
      const heading = turn.add(left.mul(own.sub(0.5)).mul(1.6)).toVar();
      const along = vec3(sin(heading), 0, cos(heading)).toVar();
      const right = vec3(cos(heading), 0, sin(heading).negate()).toVar();
      const roll = left.mul(spin).add(own.sub(0.5).mul(0.16)).toVar();
      const across = right.mul(cos(roll)).add(vec3(0, 1, 0).mul(sin(roll))).toVar();
      const up = cross(along, across).toVar();
      const corner = positionGeometry.xy;
      const bend = own.mul(0.004).add(0.0008);
      const slope = corner.y.mul(bend).mul(2 / HALF[1]);
      facing.assign(up.sub(along.mul(slope)).normalize());

      const gone = smoothstep(0, 0.9, this.age.sub(LIES).sub(own.mul(GOES)));
      const near = smoothstep(...NEAR, cameraPosition.distance(at));
      const size = step(0, since).mul(gone.oneMinus()).mul(near).mul(own.mul(0.35).add(0.8));
      return at
        .add(across.mul(corner.x.mul(HALF[0]).mul(size)))
        .add(along.mul(corner.y.mul(HALF[1]).mul(size)))
        .add(up.mul(corner.y.mul(corner.y).mul(bend).mul(size)));
    })();
    m.normalNode = cameraViewMatrix.mul(vec4(facing, 0)).xyz.normalize().mul(faceDirection);
    const color = varying(paint) as unknown as V4;
    m.colorNode = vec4(color.rgb, 1);
    m.metalnessNode = color.a as unknown as F;
    // Thin paper: some of the light on its other side comes through.
    m.emissiveNode = color.rgb.mul(levels.night.mul(0.035).add(0.02)).mul(levels.house);
    return m;
  }

  /** Lays the pieces on the things of the room, for about `ms`. Returns whether that is done. */
  place(under: Under, ms: number): boolean {
    if (this.ready) return true;
    if (!this.plan.place(under, ms)) return false;
    for (const values of this.placed) values.needsUpdate = true;
    return (this.ready = true);
  }

  /** `age` is the seconds since the party began. Returns whether any piece is still there. */
  update(age: number): boolean {
    this.age.value = age;
    return (this.mesh.visible = age < Math.max(SETTLED, LIES + GOES + 1));
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
