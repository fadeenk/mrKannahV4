import {
  CustomBlending,
  HalfFloatType,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  MaxEquation,
  NearestFilter,
  NoColorSpace,
  OneFactor,
  PlaneGeometry,
  RedFormat,
  RenderTarget,
  type Texture,
} from "three";
import { Mesh, NodeMaterial, type Node, type WebGPURenderer } from "three/webgpu";
import { attribute, float, max, min, mix, select, step, varying, vec2, vec4 } from "three/tsl";
import { FRONT, MOON_VIEW, NEAR_VIEW, SHADE, SUN_SLANT, SUN_VIEW, type Slant } from "./house-shade.ts";
import type { Solid } from "./house-writer.ts";
import { drawInto, quadUV } from "./sky-dome";
import { MOON } from "./sky-moon";

type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

export const MOON_SLANT: Slant = [MOON.x / MOON.z, MOON.y / MOON.z];

const BANDS = [
  { slant: SUN_SLANT, view: SUN_VIEW },
  { slant: SUN_SLANT, view: NEAR_VIEW },
  { slant: MOON_SLANT, view: MOON_VIEW },
  { slant: MOON_SLANT, view: NEAR_VIEW },
] as const;

/**
 * Who in our house shades whom, drawn once from its boxes. The picture has four bands, one below the other: the
 * front of the house along the sun's light and along the moon's, each as a whole and from close by. A pixel holds
 * 1 / (metres from the first thing in the light's way to `FRONT`), or 0: a half float is finest where that is near.
 */
export class HouseShadows {
  private readonly target = new RenderTarget(SHADE.wide, SHADE.high * BANDS.length, {
    format: RedFormat,
    type: HalfFloatType,
    colorSpace: NoColorSpace,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });

  private mesh: Mesh<InstancedBufferGeometry, NodeMaterial> | null = null;

  constructor() {
    this.target.texture.name = "HouseShade";
  }

  /** Lit everywhere until it is drawn. */
  get picture(): Texture {
    return this.target.texture;
  }

  /** Draws the picture, or returns false while its shader still compiles: ask again in the next frame. */
  draw(renderer: WebGPURenderer, solids: readonly Solid[]): boolean {
    this.mesh ??= boxes(solids);
    const before = renderer.info.render.drawCalls;
    drawInto(renderer, this.target, this.mesh);
    if (renderer.info.render.drawCalls === before) return false;
    this.clear();
    return true;
  }

  private clear(): void {
    this.mesh?.geometry.dispose();
    this.mesh?.material.dispose();
    this.mesh = null;
  }

  dispose(): void {
    this.clear();
    this.target.dispose();
  }
}

/** For each band and box a quad around the shadow of the box. */
function boxes(solids: readonly Solid[]): Mesh<InstancedBufferGeometry, NodeMaterial> {
  const count = solids.length * BANDS.length;
  const [low, high] = [new Float32Array(count * 3), new Float32Array(count * 3)];
  const [light, view] = [new Float32Array(count * 3), new Float32Array(count * 4)];
  let i = 0;
  for (const [band, { slant, view: v }] of BANDS.entries())
    for (const s of solids) {
      low.set([s.x0, s.y0, s.z0], i * 3);
      high.set([s.x1, s.y1, s.z1], i * 3);
      light.set([slant[0], slant[1], band], i * 3);
      view.set([v.x0, v.y0, v.x1 - v.x0, v.y1 - v.y0], i * 4);
      i++;
    }
  const geometry = new InstancedBufferGeometry();
  const quad = new PlaneGeometry(2, 2);
  geometry.setAttribute("position", quad.getAttribute("position"));
  geometry.setIndex(quad.index);
  geometry.instanceCount = count;
  for (const [name, array, size] of [["boxLow", low, 3], ["boxHigh", high, 3], ["lightWay", light, 3], ["bandView", view, 4]] as const)
    geometry.setAttribute(name, new InstancedBufferAttribute(array, size));

  const [a, b, l, v] = [attribute<"vec3">("boxLow", "vec3"), attribute<"vec3">("boxHigh", "vec3"), attribute<"vec3">("lightWay", "vec3"), attribute<"vec4">("bandView", "vec4")];
  // The box moved along the light to z = 0, one pixel wider all around, and cut at the border of its band.
  const pixel = v.zw.div(vec2(SHADE.wide, SHADE.high));
  const [back, front] = [l.xy.mul(a.z), l.xy.mul(b.z)];
  const from = max(a.xy.sub(max(back, front)).sub(pixel), v.xy);
  const to = max(min(b.xy.sub(min(back, front)).add(pixel), v.xy.add(v.zw)), from);
  const flat = mix(from, to, quadUV()) as unknown as V2;
  const place = flat.sub(v.xy).div(v.zw);
  const material = new NodeMaterial();
  material.name = "HouseShade";
  material.vertexNode = vec4(place.x.mul(2).sub(1), float(1).sub(place.y.add(l.z).mul(2 / BANDS.length)), 0, 1);

  const at = varying(flat) as unknown as V2;
  const [lo, hi, way] = [varying(a), varying(b), varying(l)] as unknown as [V3, V3, V3];
  // Along the light, the box lies between two planes in x, two in y and two in z.
  const [one, two] = [lo.xy.sub(at).div(way.xy), hi.xy.sub(at).div(way.xy)];
  const [enter, leave] = [min(one, two), max(one, two)];
  const first = min(min(leave.x, leave.y), hi.z).toVar();
  const isHit = step(max(max(enter.x, enter.y), lo.z), first);
  material.fragmentNode = vec4(select(isHit.greaterThan(0.5), float(FRONT).sub(first).reciprocal(), 0), 0, 0, 1) as V4;
  material.depthTest = material.depthWrite = false;
  material.transparent = true;
  material.blending = CustomBlending;
  material.blendEquation = MaxEquation;
  material.blendSrc = material.blendDst = OneFactor;
  const mesh = new Mesh(geometry, material);
  mesh.frustumCulled = false;
  return mesh;
}
