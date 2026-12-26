import { AdditiveBlending, InstancedBufferGeometry, PlaneGeometry, Vector4 } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  cameraProjectionMatrix,
  cameraViewMatrix,
  clamp,
  dot,
  exp,
  float,
  Fn,
  instanceIndex,
  max,
  mix,
  positionGeometry,
  smoothstep,
  uniformArray,
  varying,
  vec2,
  vec3,
  vec4,
} from "three/tsl";
import { AMBER } from "./orbs";
import { ORB_COUNT, ORB_RADIUS } from "./places.ts";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V4 = Node<"vec4">;

/** One halo for each ball, then one travelling light for each. */
const COUNT = ORB_COUNT * 2;
/** Draws after the rain glass, which paints over everything behind it. */
const ORDER = 8;

/** Soft light in the air: the halo of a ball, the ring of a find, and the light that travels with a tail. */
export class Glows {
  readonly mesh: Mesh;
  /** Head of the light and its radius, metres. */
  readonly head = Array.from({ length: COUNT }, () => new Vector4());
  /** End of its tail, and its strength. A halo has its tail at its head. */
  readonly tail = Array.from({ length: COUNT }, () => new Vector4());
  /** Radius and strength of the ring, metres from the ball's middle forward to the halo, 1 if the ball rests on something. */
  readonly ring = Array.from({ length: COUNT }, () => new Vector4());
  private readonly material = new MeshBasicNodeMaterial();

  constructor() {
    const row = (values: Vector4[]): V4 => uniformArray<"vec4">(values, "vec4").element(instanceIndex) as unknown as V4;
    const head = row(this.head);
    const tail = row(this.tail);
    const ring = row(this.ring);
    const light = varying(vec4(head.w, tail.w, ring.x, ring.y)) as unknown as V4;

    const a = cameraViewMatrix.mul(vec4(head.xyz, 1)).xyz;
    const b = cameraViewMatrix.mul(vec4(tail.xyz, 1)).xyz;
    const long = varying(a.xy.sub(b.xy).length()) as unknown as F;
    const across = varying(vec2(0)) as unknown as V2;
    const rests = varying(ring.w) as unknown as F;
    const up = varying(cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xy) as unknown as V2;
    this.material.vertexNode = Fn(() => {
      const from = b.toVar();
      const to = a.toVar();
      const along = to.xy.sub(from.xy).toVar();
      const length = along.length().toVar();
      const x = mix(vec2(1, 0), along.div(max(length, 1e-5)), smoothstep(1e-4, 2e-4, length)).toVar();
      const y = vec2(x.y.negate(), x.x);
      const reach = max(head.w, ring.x.mul(1.5)).mul(1.02).toVar();
      const forward = positionGeometry.x.mul(length.mul(0.5).add(reach)).toVar();
      const side = positionGeometry.y.mul(reach).toVar();
      across.assign(vec2(forward.add(length.mul(0.5)), side));
      const middle = mix(from, to, 0.5);
      // Just inside the front of the ball: the stars stay clear, and what hides the ball hides the halo too.
      const near = middle.add(vec3(x.mul(forward).add(y.mul(side)), 0));
      const lifted = near.mul(float(1).sub(clamp(ring.z.div(max(middle.length(), 0.05)), 0, 0.5)));
      return cameraProjectionMatrix.mul(vec4(lifted, 1));
    })();
    this.material.fragmentNode = Fn(() => {
      const share = clamp(across.x.div(max(long, 1e-4)), 0, 1).toVar();
      const moving = smoothstep(1e-4, 2e-4, long);
      const nearest = vec2(across.x.sub(share.mul(long)), across.y);
      const d = nearest.length().div(max(light.x, 1e-4)).toVar();
      const width = mix(1, mix(0.24, 1, share), moving);
      const e = d.div(width).toVar();
      const edge = smoothstep(1, 0.5, d);
      const body = exp(e.mul(e).mul(-9)).mul(0.9).add(exp(e.mul(-3.6)).mul(0.24)).mul(edge);
      const fade = mix(1, share.mul(share), moving);
      const r = across.length().sub(light.z).div(max(light.z.mul(0.15), 1e-4));
      const circle = exp(r.mul(r).negate()).mul(light.w);
      const heat = clamp(float(1).sub(d.mul(2.6)), 0, 1);
      const tint = mix(vec3(...AMBER), vec3(1, 0.7, 0.32), heat);
      // It fades toward the surface that the ball rests on, or that surface cuts it along a line.
      const above = mix(1, smoothstep(-2.3, -0.7, dot(across, up).div(ORB_RADIUS)), rests);
      const total = tint.mul(body.mul(fade).mul(light.y).mul(above)).add(vec3(1, 0.42, 0.07).mul(circle));
      return vec4(total, 1);
    })();
    this.material.name = "DragonBallGlow";
    this.material.transparent = true;
    this.material.blending = AdditiveBlending;
    this.material.depthWrite = false;

    const quad = new PlaneGeometry(2, 2);
    const geometry = new InstancedBufferGeometry();
    geometry.index = quad.index;
    geometry.setAttribute("position", quad.getAttribute("position"));
    geometry.instanceCount = COUNT;
    this.mesh = new Mesh(geometry, this.material);
    this.mesh.name = "DragonBallGlow";
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = ORDER;
  }

  dispose(): void {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.material.dispose();
  }
}
