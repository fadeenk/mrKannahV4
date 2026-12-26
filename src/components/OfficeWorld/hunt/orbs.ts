import { InstancedBufferGeometry, SphereGeometry, Vector4 } from "three";
import { Mesh, type Node } from "three/webgpu";
import {
  cameraPosition,
  cameraViewMatrix,
  clamp,
  cos,
  cross,
  dot,
  exp,
  float,
  Fn,
  instanceIndex,
  max,
  mix,
  normalize,
  positionGeometry,
  positionWorld,
  pow,
  refract,
  round,
  select,
  sin,
  smoothstep,
  step,
  uniformArray,
  varying,
  vec2,
  vec3,
} from "three/tsl";
import type { Levels } from "../render/levels";
import type { ProbeLitSurface, Surfaces } from "../render/surfaces";
import { ORB_COUNT } from "./places.ts";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;

/** Linear. The glow of the four-star ball in /office. */
export const AMBER = [1, 0.34, 0.025] as const;
/** Weaker than real glass, so the stars stay readable near the edge. */
const INDEX_OF_REFRACTION = 1.22;
/** The stars float on a disc this far in front of the middle, in radii. */
const DISC = 0.12;

/** 1 inside a five-pointed star that stands upright at the origin. */
const star = Fn(([p, size, soft]: [V2, F, F]): F => {
  const slice = (Math.PI * 2) / 5;
  const angle = p.x.atan(p.y);
  const folded = angle.sub(round(angle.div(slice)).mul(slice)).abs().toVar();
  const r = p.length().toVar();
  const x = r.mul(cos(folded));
  const y = r.mul(sin(folded));
  // The edge runs from the tip (size, 0) to the notch between two points.
  const notch = 0.44;
  const nx = notch * Math.cos(slice / 2);
  const ny = notch * Math.sin(slice / 2);
  const long = Math.hypot(ny, 1 - nx);
  const away = x.sub(size).mul(ny / long).add(y.mul((1 - nx) / long));
  return smoothstep(soft, soft.negate(), away);
});

/** One star alone, up to four in a ring, or a ring around one in the middle. */
const pattern = Fn(([p, count, soft]: [V2, F, F]): F => {
  const middle = step(4.5, count).add(step(count, 1.5));
  const ring = count.sub(middle).toVar();
  const size = select(count.lessThan(1.5), float(0.36), mix(float(0.3), float(0.19), clamp(count.sub(2).div(5), 0, 1))).toVar();
  const reach = mix(float(0.34), float(0.55), clamp(count.sub(2).div(4), 0, 1));
  const slice = float(Math.PI * 2).div(max(ring, 1)).toVar();
  // Four stars stand in a square, two side by side; the others have one at the top.
  const turn = select(ring.sub(4).abs().lessThan(0.5), float(Math.PI / 4), select(ring.sub(2).abs().lessThan(0.5), float(Math.PI / 2), float(0))).toVar();
  const angle = p.x.atan(p.y).sub(turn);
  const at = round(angle.div(slice)).mul(slice).add(turn).toVar();
  const around = star(p.sub(vec2(sin(at), cos(at)).mul(reach)), size, soft).mul(step(0.5, ring));
  return max(around, star(p, size, soft).mul(middle));
});

/** The seven balls: amber glass with red stars inside, in one draw call. */
export class Orbs {
  readonly mesh: Mesh;
  /** Middle and radius. */
  readonly at = Array.from({ length: ORB_COUNT }, () => new Vector4(0, -100, 0, 0));
  /** Direction that the stars face, and how many there are. */
  readonly face = Array.from({ length: ORB_COUNT }, () => new Vector4(0, 0, 1, 1));
  /** Own glow, how much of the drone's lamp reaches the ball, and how far its stars lean from upright, radians. */
  readonly shine = Array.from({ length: ORB_COUNT }, () => new Vector4());
  private readonly material: ProbeLitSurface;

  constructor(surfaces: Surfaces, levels: Levels) {
    const row = <T,>(values: Vector4[]): T => uniformArray<"vec4">(values, "vec4").element(instanceIndex) as unknown as T;
    const at = row<Node<"vec4">>(this.at);
    const centre = varying(at.xyz) as unknown as V3;
    const face = varying(row<Node<"vec4">>(this.face)) as unknown as Node<"vec4">;
    const shine = varying(row<Node<"vec4">>(this.shine)) as unknown as Node<"vec4">;

    const m = surfaces.live();
    m.name = "DragonBalls";
    m.roughness = 0.07;
    m.metalness = 0;
    m.positionNode = at.xyz.add(positionGeometry.mul(at.w));
    const outward = normalize(positionWorld.sub(centre)) as V3;
    m.normalNode = cameraViewMatrix.transformDirection(outward);

    /** What the eye meets inside: x is the stars, y the thickness of the glass, z the lamp gathered at the back. */
    const inside = Fn(() => {
      const front = normalize(vec3(face.xyz)).toVar();
      const right = normalize(cross(vec3(0, 1, 0), front)).toVar();
      const up = cross(front, right).toVar();
      const local = (v: V3): V3 => vec3(dot(v, right), dot(v, up), dot(v, front));
      const n = local(outward).toVar();
      const ray = local(refract(normalize(positionWorld.sub(cameraPosition)), outward, float(1 / INDEX_OF_REFRACTION)) as V3).toVar();
      // Seen from behind, the disc moves to the near side, so the stars are never lost.
      const disc = select(ray.z.lessThan(0), float(DISC), float(-DISC));
      const along = disc.sub(n.z).div(select(ray.z.abs().lessThan(0.05), float(0.05), ray.z)).toVar();
      const hit = n.add(ray.mul(along)).toVar();
      const lean = vec2(cos(shine.z), sin(shine.z)).toVar();
      const across = hit.x.mul(lean.x).sub(hit.y.mul(lean.y)).toVar();
      const high = hit.x.mul(lean.y).add(hit.y.mul(lean.x));
      const mirrored = select(ray.z.lessThan(0), across, across.negate());
      const soft = hit.xy.fwidth().length().mul(0.7).clamp(0.012, 0.2);
      const seen = step(0, along).mul(smoothstep(0.94, 0.86, hit.length()));
      const stars = pattern(vec2(mirrored, high), face.w, soft).mul(seen);
      const deep = clamp(dot(n, ray).negate(), 0, 1).toVar();
      const back = n.add(ray.mul(deep.mul(2)));
      const spot = pow(clamp(dot(back, local(vec3(levels.lampDirection))), 1e-4, 1), 9);
      return vec3(stars, deep, spot);
    })().toVar();

    const amber = vec3(...AMBER);
    m.colorNode = Fn(() => {
      const glass = mix(vec3(0.3, 0.058, 0.002), vec3(0.15, 0.019, 0.0005), inside.y);
      return mix(glass, vec3(0.025, 0.0002, 0.0002), inside.x);
    })();
    m.emissiveNode = Fn(() => {
      const clear = float(1).sub(inside.x.mul(0.93));
      const own = mix(0.16, 0.72, inside.y.mul(inside.y)).mul(shine.x);
      const hot = exp(shine.x.sub(1).max(0)).sub(1);
      const lamp = inside.z.mul(0.42).add(inside.y.mul(0.02)).mul(shine.y);
      const lit = mix(vec3(1, 0.17, 0.004), amber, inside.y).mul(own.add(lamp)).add(vec3(1, 0.72, 0.34).mul(hot.mul(inside.y).mul(1.6)));
      return lit.mul(clear).add(vec3(0.3, 0.002, 0.001).mul(inside.x).mul(own.mul(0.3)));
    })();
    this.material = m;

    const ball = new SphereGeometry(1, 40, 28);
    const geometry = new InstancedBufferGeometry();
    geometry.index = ball.index;
    geometry.setAttribute("position", ball.getAttribute("position"));
    geometry.setAttribute("normal", ball.getAttribute("normal"));
    geometry.instanceCount = ORB_COUNT;
    this.mesh = new Mesh(geometry, m);
    this.mesh.name = "DragonBalls";
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = this.mesh.receiveShadow = true;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
