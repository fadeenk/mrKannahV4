import { HalfFloatType, LinearFilter, OrthographicCamera, PlaneGeometry, RenderTarget, Scene } from "three";
import { Mesh, NodeMaterial, type Node, type WebGPURenderer } from "three/webgpu";
import { dot, float, Fn, max, mix, positionGeometry, texture, uniform, vec2, vec3, vec4 } from "three/tsl";
import { compileInto } from "../render/renderer";

type F = Node<"float">;
type V2 = Node<"vec2">;
type V3 = Node<"vec3">;
type V4 = Node<"vec4">;

/** More of the picture goes to the sky near the horizon, where clouds are small and visitors look. */
const LOW = 1.2;
/** The picture reaches a little below the horizon, so that its rim never shows. */
const RIM = 1.04;
const LOWEST = -0.012;
/** Parts in one frame while nothing shows yet. */
const FIRST = 8;

/** Where a direction lies in the picture of the sky. The middle is the point overhead. */
export const toDome = (d: V3): V2 => d.xz.div(max(d.y, LOWEST).mul(LOW).add(1)).div(2 * RIM).add(0.5);

/** The direction that a place in the picture shows. Its `y` is below `LOWEST` beyond the rim. */
export const fromDome = Fn(([at]: [V2]): V3 => {
  const q = at.sub(0.5).mul(2 * RIM).toVar();
  const r2 = dot(q, q).toVar();
  const a = r2.mul(LOW * LOW).add(1).toVar();
  const y = max(r2.mul(r2).mul(LOW * LOW).sub(a.mul(r2.sub(1))), 0).sqrt().sub(r2.mul(LOW)).div(a).toVar();
  const flat = q.mul(y.mul(LOW).add(1));
  return vec3(flat.x, y, flat.y).normalize();
});

/** A quad over the whole target. */
export function fullQuad(name: string, output: Node<"vec4">): Mesh {
  const m = new NodeMaterial();
  m.name = name;
  m.vertexNode = vec4(positionGeometry.xy, 0, 1);
  m.fragmentNode = output;
  m.depthTest = m.depthWrite = false;
  const mesh = new Mesh(new PlaneGeometry(2, 2), m);
  mesh.frustumCulled = false;
  return mesh;
}

/** The place in the target's picture at a pixel of `fullQuad`, with 0 at the top on both backends. */
export const quadUV = (): V2 => vec2(positionGeometry.x.mul(0.5).add(0.5), positionGeometry.y.mul(-0.5).add(0.5));

const camera = new OrthographicCamera();
const nowhere = new Scene();

/** Draws `mesh` into a target from inside the render of another picture. */
export function drawInto(renderer: WebGPURenderer, target: RenderTarget, mesh: Mesh, layer = 0): void {
  const before = { target: renderer.getRenderTarget(), face: renderer.getActiveCubeFace(), clear: renderer.autoClear };
  renderer.autoClear = false;
  renderer.setRenderTarget(target, layer);
  renderer.render(mesh, camera);
  renderer.setRenderTarget(before.target, before.face);
  renderer.autoClear = before.clear;
}

/** Compiles between two frames, because three cannot compile while it draws. */
export async function compileQuad(renderer: WebGPURenderer, target: RenderTarget, mesh: Mesh): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await compileInto(target, renderer, mesh, camera, nowhere);
}

export type DomeOptions = {
  name: string;
  /** Edge of the picture, pixels. */
  size: number;
  /** The picture is made in tiles x tiles parts, so that no frame has to do all of it. A part has whole pixels. */
  tiles: number;
  /** What the sky shows along a direction. */
  draw: (d: V3, at: V2) => V4;
  /** Called at the start of each picture: sets the uniforms that `draw` reads, and gives the time that it shows. */
  begin: () => number;
};

/**
 * A slow picture of the whole sky. It is drawn part by part while the last two pictures cross over into each other,
 * so an expensive sky costs a little in each frame and still moves.
 */
export class SkyDome {
  /** The two that show, the older one first. */
  private readonly shown: RenderTarget[];
  private readonly work: RenderTarget;
  private readonly quad: Mesh;
  private readonly finish: Mesh;
  private readonly parts: readonly (readonly [number, number])[];
  private readonly older;
  private readonly newer;
  private readonly olderAt = uniform(0);
  private readonly newerAt = uniform(0);
  private readonly cross = uniform(1);
  private part = 0;
  /** Whole pictures that were drawn. */
  pictures = 0;
  private started = 0;
  private compiling: Promise<void> | null = null;
  private compiled = false;
  /** 0 until there is a picture, then up to 1 over some frames. */
  readonly there = uniform(0);

  constructor(private readonly options: DomeOptions) {
    const { name, size, tiles, draw } = options;
    const [work, ...shown] = [0, 1, 2].map((i) => {
      const t = new RenderTarget(size, size, { type: HalfFloatType, depthBuffer: false });
      t.texture.name = `${name} ${i}`;
      t.texture.generateMipmaps = false;
      t.texture.minFilter = t.texture.magFilter = LinearFilter;
      return t;
    });
    this.work = work;
    this.shown = shown;
    work.scissorTest = true;
    this.older = texture(shown[0].texture);
    this.newer = texture(shown[1].texture);
    const at = quadUV();
    this.quad = fullQuad(name, Fn(() => draw(fromDome(at), at))());
    // Four reads that lie between pixels weigh 3 x 3 of them: that takes out the grain of the steps along a ray.
    const raw = texture(work.texture);
    const read = (x: number, y: number): V4 => raw.sample(at.add(vec2(x, y).mul(0.5 / size))).level(float(0)) as unknown as V4;
    this.finish = fullQuad(`${name}, smooth`, read(-1, -1).add(read(1, -1)).add(read(-1, 1)).add(read(1, 1)).mul(0.25));
    // Parts that lie beyond the horizon stay empty.
    const all = Array.from({ length: tiles * tiles }, (_, i) => [i % tiles, Math.floor(i / tiles)] as const);
    const near = (i: number): number => Math.max(0, Math.abs((i + 0.5) / tiles - 0.5) - 0.5 / tiles);
    this.parts = all.filter(([x, y]) => Math.hypot(near(x), near(y)) < 0.5);
  }

  /** The sky along a direction. `drift` says where that direction was so many seconds ago. */
  look(d: V3, now: F, drift: (d: V3, seconds: F) => V3): V4 {
    const from = this.older.sample(toDome(drift(d, now.sub(this.olderAt)))).level(float(0));
    const to = this.newer.sample(toDome(drift(d, now.sub(this.newerAt)))).level(float(0));
    return mix(from as unknown as V4, to as unknown as V4, this.cross).mul(this.there);
  }

  /** Compiles its two shaders. The first `step` asks for it too. */
  prepare(renderer: WebGPURenderer): void {
    this.compiling ??= compileQuad(renderer, this.work, this.quad)
      .then(() => compileQuad(renderer, this.shown[0], this.finish))
      .then(() => {
        this.compiled = true;
      })
      .catch((error: unknown) => console.warn(`[office-next] the sky shows no ${this.options.name}.`, error));
  }

  /** Draws the next `count` parts. `atOnce` draws a whole picture and shows it without a cross-over. */
  step(renderer: WebGPURenderer, count: number, atOnce = false): void {
    if (!this.compiled) return this.prepare(renderer);
    if (atOnce) {
      this.part = 0;
      do this.drawPart(renderer);
      while (this.part > 0);
      this.cross.value = 1;
      this.there.value = 1;
      return;
    }
    if (this.pictures < 1) {
      for (let i = 0; i < FIRST; i++) this.drawPart(renderer);
      this.cross.value = 1;
      return;
    }
    this.there.value = Math.min(1, this.there.value + 0.04);
    for (let i = 0; i < count; i++) this.drawPart(renderer);
    this.cross.value = this.pictures < 2 ? 1 : this.part / this.parts.length;
  }

  private drawPart(renderer: WebGPURenderer): void {
    const { size, tiles, begin } = this.options;
    const { work, shown } = this;
    if (this.part === 0) this.started = begin();
    const [x, y] = this.parts[this.part];
    const edge = size / tiles;
    work.scissor.set(x * edge, y * edge, edge, edge);
    drawInto(renderer, work, this.quad);
    this.part++;
    if (this.part < this.parts.length) return;
    this.part = 0;
    this.pictures++;
    // The cross-over has ended, so nobody sees the older one now.
    drawInto(renderer, shown[0], this.finish);
    shown.reverse();
    this.older.value = shown[0].texture;
    this.newer.value = shown[1].texture;
    this.olderAt.value = this.newerAt.value;
    this.newerAt.value = this.started;
  }

  dispose(): void {
    for (const t of [this.work, ...this.shown]) t.dispose();
    for (const q of [this.quad, this.finish]) {
      q.geometry.dispose();
      (q.material as NodeMaterial).dispose();
    }
  }
}
