import { AdditiveBlending, InstancedBufferAttribute, InstancedBufferGeometry, PlaneGeometry, Vector3 } from "three";
import { Mesh, MeshBasicNodeMaterial, type Node } from "three/webgpu";
import {
  cameraPosition,
  cameraProjectionMatrix,
  cameraViewMatrix,
  dot,
  exp,
  float,
  Fn,
  instancedBufferAttribute,
  max,
  mix,
  positionGeometry,
  screenSize,
  select,
  smoothstep,
  varying,
  vec3,
  vec4,
} from "three/tsl";
import { random } from "./random.ts";

type F = Node<"float">;
type V3 = Node<"vec3">;

const COUNT = 1800;
const POWER = 0.6;
const FAR = 590;

export function buildStars(hidden: (d: V3) => F, open: F): Mesh {
  const rnd = random(4242);
  const bell = (): number => rnd() + rnd() + rnd() - 1.5;
  const data = new Float32Array(COUNT * 4);
  const v = new Vector3();
  for (let i = 0; i < COUNT; i++) {
    do v.set(bell(), bell(), bell()).normalize();
    while (v.y < 0.03);
    const bright = Math.min(1.5, 0.032 * (1 - rnd() * 0.999) ** -0.6);
    data.set([v.x, v.y, v.z, bright], i * 4);
  }
  const quad = new PlaneGeometry(2, 2);
  const geometry = new InstancedBufferGeometry();
  geometry.index = quad.index;
  geometry.setAttribute("position", quad.getAttribute("position"));
  const stars = new InstancedBufferAttribute(data, 4);
  geometry.setAttribute("star", stars);
  geometry.instanceCount = COUNT;

  const star = instancedBufferAttribute<"vec4">(stars, "vec4");
  const across = varying(positionGeometry.xy);
  const light = varying(vec3(0));
  const sharp = varying(float(0));
  const m = new MeshBasicNodeMaterial();
  m.name = "Stars";
  m.vertexNode = Fn(() => {
    const d = vec3(star.xyz);
    const bright = star.w;
    const at = cameraProjectionMatrix.mul(cameraViewMatrix).mul(vec4(cameraPosition.add(d.mul(FAR)), 1)).toVar();
    const size = max(screenSize.y.div(900), 0.9).mul(mix(1.5, 4.2, bright)).toVar();
    sharp.assign(mix(3.4, 13, bright.min(1)));
    const warm = dot(d, vec3(913.1, 377.7, 591.3)).sin().mul(0.5).add(0.5);
    const tint = mix(vec3(0.72, 0.84, 1.15), vec3(1.12, 0.92, 0.72), warm.mul(warm));
    const air = smoothstep(0.04, 0.42, d.y);
    light.assign(tint.mul(bright.mul(POWER)).mul(air).mul(float(1).sub(hidden(d))).mul(open));
    const shows = max(light.x, light.z).greaterThan(0.0012);
    return select(shows, vec4(at.xy.add(positionGeometry.xy.mul(size).mul(2).div(screenSize).mul(at.w)), at.zw), vec4(0, 0, 2, 1));
  })();
  m.fragmentNode = Fn(() => {
    const r2 = dot(across, across);
    const glow = exp(r2.mul(-3.4)).sub(0.033);
    return vec4(light.mul(max(mix(glow.mul(0.2), exp(r2.mul(sharp.negate())), 0.85), 0)).mul(smoothstep(1, 0.7, r2)), 1);
  })();
  m.transparent = true;
  m.blending = AdditiveBlending;
  m.depthWrite = false;
  const mesh = new Mesh(geometry, m);
  mesh.name = "Stars";
  mesh.frustumCulled = false;
  mesh.renderOrder = 4.1;
  return mesh;
}
