import { BufferAttribute, BufferGeometry, Color, Sphere, Vector3 } from "three";
import { groupByKind } from "./by-kind.ts";
import { STREET_Y } from "./layout.ts";
import { EYES } from "./quarter-lots.ts";

export const SURFACE = { wall: 0, opening: 1, tiles: 2, eave: 3, plain: 4, ground: 5, water: 6, lamp: 7, carpet: 8 } as const;
export type Surface = (typeof SURFACE)[keyof typeof SURFACE];
export const QUARTER_DRAWS: readonly (readonly Surface[])[] = [
  [SURFACE.wall, SURFACE.tiles, SURFACE.eave, SURFACE.plain, SURFACE.water, SURFACE.lamp],
  [SURFACE.opening],
  [SURFACE.ground, SURFACE.carpet],
];

export const PATTERN = {
  smooth: 0,
  concrete: 1,
  block: 2,
  gravel: 3,
  coat: 4,
  grille: 5,
  slats: 6,
  pavers: 7,
  stepping: 8,
  lawn: 9,
  planks: 10,
  screen: 11,
  stone: 12,
  fan: 13,
  ashlar: 14,
  solar: 15,
} as const;

export const SHAPE = { window: 0, arched: 1, frosted: 2, door: 3, doorWithGlass: 4, garage: 5, garageWithGlass: 6, patio: 7, vent: 8, porch: 9 } as const;

export const LIT = { dark: 0, warm: 1, cool: 2, screen: 3 } as const;

export const SEEDS = 1024;
export const PANE = 16;

export type Ink = {
  surface: Surface;
  code: number;
  seed: number;
  top: number;
  lift: number;
  tone: readonly [number, number, number, number];
  pane: readonly [number, number, number, number];
};

export type InkOptions = Partial<Pick<Ink, "code" | "seed" | "top" | "lift" | "pane">> & { extra?: number };

const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
const NONE = [0, 0, 0, 0] as const;

export function ink(surface: Surface, color: Color, { code = 0, seed = 0, top = 0, lift = 0, pane = NONE, extra = 0 }: InkOptions = {}): Ink {
  return {
    surface,
    code,
    seed: Math.floor(seed * SEEDS) / SEEDS,
    top,
    lift,
    tone: [byte(Math.sqrt(color.r)), byte(Math.sqrt(color.g)), byte(Math.sqrt(color.b)), byte(extra)],
    pane,
  };
}

export const inPane = (color: Color, last = 0): Ink["pane"] => [Math.sqrt(color.r), Math.sqrt(color.g), Math.sqrt(color.b), last];

export type V3 = readonly [number, number, number];

type Numbers = Float32Array | Uint8Array | Int8Array | Uint16Array | Int16Array | Uint32Array;

export function grown<T extends Numbers>(old: T, need: number): T {
  if (need <= old.length) return old;
  const more = new (old.constructor as new (size: number) => T)(Math.ceil(need * 1.5));
  more.set(old as never);
  return more;
}

export type RoofForm = { x: readonly [number, number]; y: readonly [number, number]; z: readonly [number, number]; along: "x" | "z"; hip: number };

export type Drawing = Pick<QuarterWriter, "face" | "box" | "drum" | "roof">;

const START = { corners: 170_000, triangles: 88_000 } as const;

export class QuarterWriter {
  private position: Float32Array;
  private normal: Int8Array;
  private cell: Float32Array;
  private pane: Uint16Array;
  private tone: Uint8Array;
  private info: Float32Array;
  private index: Uint32Array;
  private corners = 0;
  private indices = 0;

  constructor({ corners, triangles }: { corners: number; triangles: number } = START) {
    this.position = new Float32Array(corners * 3);
    this.normal = new Int8Array(corners * 4);
    this.cell = new Float32Array(corners * 2);
    this.pane = new Uint16Array(corners * 4);
    this.tone = new Uint8Array(corners * 4);
    this.info = new Float32Array(corners * 4);
    this.index = new Uint32Array(triangles * 3);
  }

  corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, paint: Ink): number {
    const i = this.corners++;
    if (this.corners * 3 > this.position.length) this.grow();
    const { position, normal, cell, pane, tone, info } = this;
    position[i * 3] = x;
    position[i * 3 + 1] = y;
    position[i * 3 + 2] = z;
    cell[i * 2] = u;
    cell[i * 2 + 1] = v;
    const o = i * 4;
    normal[o] = nx * 127;
    normal[o + 1] = ny * 127;
    normal[o + 2] = nz * 127;
    normal[o + 3] = paint.lift;
    for (let k = 0; k < 4; k++) {
      pane[o + k] = paint.pane[k] * 65535;
      tone[o + k] = paint.tone[k];
    }
    info[o] = paint.surface;
    info[o + 1] = paint.seed;
    info[o + 2] = paint.top;
    info[o + 3] = paint.code;
    return i;
  }

  private grow(): void {
    const n = this.corners;
    this.position = grown(this.position, n * 3);
    this.normal = grown(this.normal, n * 4);
    this.cell = grown(this.cell, n * 2);
    this.pane = grown(this.pane, n * 4);
    this.tone = grown(this.tone, n * 4);
    this.info = grown(this.info, n * 4);
  }

  triangle(a: number, b: number, c: number): void {
    const i = this.indices;
    this.indices += 3;
    this.index = grown(this.index, this.indices);
    this.index[i] = a;
    this.index[i + 1] = b;
    this.index[i + 2] = c;
  }

  face(corners: readonly number[], n: V3, paint: Ink, uv: readonly number[], turned = false): void {
    const count = corners.length / 3;
    const first = this.corners;
    for (let i = 0; i < count; i++) this.corner(corners[i * 3], corners[i * 3 + 1], corners[i * 3 + 2], n[0], n[1], n[2], uv[i * 2], uv[i * 2 + 1], paint);
    for (let i = 1; i < count - 1; i++) {
      if (turned) this.triangle(first, first + i + 1, first + i);
      else this.triangle(first, first + i, first + i + 1);
    }
  }

  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, side: Ink, lid: Ink | null = side): void {
    const [w, d, h] = [x1 - x0, z1 - z0, y1 - y0];
    if (EYES.z0 < z0) this.face([x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0], [0, 0, -1], side, [w, 0, 0, 0, 0, h, w, h]);
    if (EYES.z1 > z1) this.face([x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1], [0, 0, 1], side, [0, 0, w, 0, w, h, 0, h]);
    if (EYES.x0 < x0) this.face([x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0], [-1, 0, 0], side, [0, 0, d, 0, d, h, 0, h]);
    if (EYES.x1 > x1) this.face([x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1], [1, 0, 0], side, [d, 0, 0, 0, 0, h, d, h]);
    if (lid) this.face([x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0], [0, 1, 0], lid, [0, d, w, d, w, 0, 0, 0]);
  }

  drum(x: number, z: number, y0: number, y1: number, r0: number, r1: number, sides: number, paint: Ink, lid: Ink | null = null): void {
    const slope = (r0 - r1) / Math.max(0.01, y1 - y0);
    const long = Math.hypot(1, slope);
    const first = this.corners;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      this.corner(x + c * r0, y0, z + s * r0, c / long, slope / long, s / long, a * r0, 0, paint);
      this.corner(x + c * r1, y1, z + s * r1, c / long, slope / long, s / long, a * r0, y1 - y0, paint);
    }
    for (let i = 0; i < sides; i++) {
      const k = first + i * 2;
      this.triangle(k, k + 1, k + 2);
      this.triangle(k + 2, k + 1, k + 3);
    }
    if (!lid) return;
    const middle = this.corner(x, y1, z, 0, 1, 0, 0, 0, lid);
    const rim = Array.from({ length: sides + 1 }, (_, i) => {
      const a = (i / sides) * Math.PI * 2;
      return this.corner(x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1, 0, 1, 0, Math.cos(a) * r1, Math.sin(a) * r1, lid);
    });
    for (let i = 0; i < sides; i++) this.triangle(middle, rim[i + 1], rim[i]);
  }

  roof(_form: RoofForm): void {}

  get triangles(): number {
    return this.indices / 3;
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.position.subarray(0, this.corners * 3), 3));
    g.setAttribute("normal", new BufferAttribute(this.normal.subarray(0, this.corners * 4), 4, true));
    g.setAttribute("cell", new BufferAttribute(this.cell.subarray(0, this.corners * 2), 2));
    g.setAttribute("pane", new BufferAttribute(this.pane.subarray(0, this.corners * 4), 4, true));
    g.setAttribute("tone", new BufferAttribute(this.tone.subarray(0, this.corners * 4), 4, true));
    g.setAttribute("info", new BufferAttribute(this.info.subarray(0, this.corners * 4), 4));
    g.setIndex(new BufferAttribute(this.index.subarray(0, this.indices), 1));
    g.boundingSphere = new Sphere(new Vector3(0, STREET_Y + 8, 0), 660);
    groupByKind(g, QUARTER_DRAWS);
    return g;
  }
}
