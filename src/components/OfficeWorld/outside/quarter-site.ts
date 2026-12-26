import type { HeightMap } from "./city-map.ts";
import { STREET_Y } from "./layout.ts";
import type { Lamp } from "./lamp-map.ts";
import { EYES, type Level, type Lot } from "./quarter-lots.ts";
import { ink, inPane, LIT, PANE, PATTERN, SHAPE, SURFACE, type Drawing, type Ink, type V3 } from "./quarter-writer.ts";
import { Color } from "three";

/** Learns how high things stand, for the shadows far out. */
export type Heights = Pick<HeightMap, "raise">;

/** The sides of a house as seen from its street: the front looks at the pavement, the garage stands on the left. */
export type Side = "front" | "back" | "left" | "right";
type Span = readonly [number, number];
export type Rect = { u: Span; v: Span };

/** What the roofs of one house share. */
export type RoofLook = { tiles: Color; fascia: Color; seed: number; pitch: number; flatTiles: boolean };

export type OpeningLook = {
  shape?: (typeof SHAPE)[keyof typeof SHAPE];
  /** Panes across and up. */
  cols?: number;
  rows?: number;
  /** Colour of the band around it, or of the door itself. */
  color: Color;
  /** Width of the band around it, metres. */
  band?: number;
  bronze?: boolean;
  /** 0 open, 1 a closed blind. */
  blind?: number;
  lit?: number;
  seed?: number;
};

/** Metres that a roof reaches past its walls. */
export const EAVE = 0.5;
const RAKE = 0.32;
const CAP = new Color(1.12, 1.08, 1.04);

/**
 * One lot with its own axes: `u` across it with the garage below zero, `v` inward from the pavement, `y` over the
 * street. It turns and mirrors what is written on it, and leaves out faces that no camera sees.
 */
export class Site {
  readonly level: Level;
  private readonly ex: 1 | -1;
  private readonly ez: 1 | -1;

  readonly out: Drawing;
  readonly lot: Lot;
  private readonly heights: Heights;
  private readonly lamps: Lamp[];

  constructor(out: Drawing, lot: Lot, heights: Heights, lamps: Lamp[]) {
    this.out = out;
    this.lot = lot;
    this.heights = heights;
    this.lamps = lamps;
    this.level = lot.level;
    this.ex = lot.mirror ? -1 : 1;
    this.ez = lot.into;
  }

  at(u: number, v: number): [x: number, z: number] {
    return [this.lot.x + this.ex * u, this.lot.z + this.ez * v];
  }

  /** The direction (u, v) of the lot in the world. */
  toward(u: number, v: number): [x: number, z: number] {
    return [this.ex * u, this.ez * v];
  }

  /** Whether any camera can see the front of a wall at this place that looks along (nu, nv). */
  private seen(u: number, v: number, nu: number, nv: number): boolean {
    const [x, z] = this.at(u, v);
    const [nx, nz] = this.toward(nu, nv);
    const byX = nx > 0.01 ? EYES.x1 > x : nx < -0.01 && EYES.x0 < x;
    const byZ = nz > 0.01 ? EYES.z1 > z : nz < -0.01 && EYES.z0 < z;
    return byX || byZ;
  }

  /** A flat face of three or four corners (u, y, v), whichever way round. */
  face(corners: readonly number[], n: V3, paint: Ink, uv: readonly number[]): void {
    const world: number[] = [];
    for (let i = 0; i < corners.length; i += 3) {
      const [x, z] = this.at(corners[i], corners[i + 2]);
      world.push(x, STREET_Y + corners[i + 1], z);
    }
    const [nx, nz] = this.toward(n[0], n[2]);
    const [ax, ay, az] = [world[3] - world[0], world[4] - world[1], world[5] - world[2]];
    const [bx, by, bz] = [world[6] - world[0], world[7] - world[1], world[8] - world[2]];
    const way = (ay * bz - az * by) * nx + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * nz;
    this.out.face(world, [nx, n[1], nz], paint, uv, way < 0);
  }

  /** An upright wall on a side: `plane` is its place across that side, `a` runs along it. */
  wall(side: Side, plane: number, a: Span, y: Span, paint: Ink): void {
    const isFront = side === "front" || side === "back";
    const n = side === "front" || side === "left" ? -1 : 1;
    const middle = (a[0] + a[1]) / 2;
    if (!(isFront ? this.seen(middle, plane, 0, n) : this.seen(plane, middle, n, 0))) return;
    const uv = [a[0], y[0], a[1], y[0], a[1], y[1], a[0], y[1]];
    if (isFront) this.face([a[0], y[0], plane, a[1], y[0], plane, a[1], y[1], plane, a[0], y[1], plane], [0, 0, n], paint, uv);
    else this.face([plane, y[0], a[0], plane, y[0], a[1], plane, y[1], a[1], plane, y[1], a[0]], [n, 0, 0], paint, uv);
  }

  /** A flat patch that looks up. */
  patch({ u, v }: Rect, y: number, paint: Ink): void {
    this.face([u[0], y, v[0], u[1], y, v[0], u[1], y, v[1], u[0], y, v[1]], [0, 1, 0], paint, [u[0], v[0], u[1], v[0], u[1], v[1], u[0], v[1]]);
  }

  /** An upright box without a floor; null leaves its lid out. */
  box({ u, v }: Rect, y: Span, side: Ink, lid: Ink | null = side): void {
    const [x0, z0] = this.at(u[0], v[0]);
    const [x1, z1] = this.at(u[1], v[1]);
    this.out.box(Math.min(x0, x1), Math.max(x0, x1), STREET_Y + y[0], STREET_Y + y[1], Math.min(z0, z1), Math.max(z0, z1), side, lid);
  }

  /** The under side of something that hangs. Only near by does a camera get under it. */
  soffit({ u, v }: Rect, y: number, paint: Ink): void {
    if (this.level === 1) this.face([u[0], y, v[0], u[1], y, v[0], u[1], y, v[1], u[0], y, v[1]], [0, -1, 0], paint, [u[0], v[0], u[1], v[0], u[1], v[1], u[0], v[1]]);
  }

  /** A plate that hangs or floats, with an under side of its own. */
  slab(rect: Rect, y: Span, side: Ink, lid: Ink, under: Ink): void {
    this.box(rect, y, side, lid);
    this.soffit(rect, y[0], under);
  }

  /** A thin panel that rises toward the back of the lot. */
  tilted({ u, v }: Rect, [low, high]: Span, paint: Ink): void {
    const [d, h] = [v[1] - v[0], high - low];
    const long = Math.hypot(d, h);
    this.face([u[0], low, v[0], u[1], low, v[0], u[1], high, v[1], u[0], high, v[1]], [0, d / long, -h / long], paint, [u[0], 0, u[1], 0, u[1], long, u[0], long]);
    const dark = { ...paint, code: PATTERN.smooth };
    this.wall("back", v[1], u, [low, high], dark);
    for (const [k, a] of u.entries()) this.face([a, low, v[0], a, low, v[1], a, high, v[1]], [k ? 1 : -1, 0, 0], dark, [0, 0, d, 0, d, h]);
  }

  /** Something this high stands here, for the shadows far out. */
  raise({ u, v }: Rect, high: number): void {
    const [x0, z0] = this.at(u[0], v[0]);
    const [x1, z1] = this.at(u[1], v[1]);
    this.heights.raise(Math.min(x0, x1), Math.max(x0, x1), Math.min(z0, z1), Math.max(z0, z1), high);
  }

  /** A window, a door or a gate in a wall. Returns false where nobody sees it. */
  opening(side: Side, plane: number, middle: number, sill: number, wide: number, high: number, look: OpeningLook, top = 0): boolean {
    const isFront = side === "front" || side === "back";
    const n = side === "front" || side === "left" ? -1 : 1;
    const [nu, nv] = isFront ? [0, n] : [n, 0];
    if (!(isFront ? this.seen(middle, plane, 0, n) : this.seen(plane, middle, n, 0))) return false;
    const { shape = SHAPE.window, cols = 1, rows = 1, color, band = 0.13, bronze = false, blind = 0, lit = LIT.dark, seed = 0 } = look;
    const paint = ink(SURFACE.opening, color, {
      code: lit + (bronze ? 4 : 0),
      seed,
      top,
      lift: this.level === 3 ? 60 : 100,
      pane: [wide / PANE, high / PANE, (cols + rows * 16 + shape * 256) / 65535, band],
      extra: blind,
    });
    const [x, z] = this.at(isFront ? middle : plane, isFront ? plane : middle);
    const [nx, nz] = this.toward(nu, nv);
    // The viewer's right hand along the wall, so that the room behind the pane stands the right way round.
    const [tx, tz] = [nz, -nx];
    const [w, h] = [wide / 2 + band, high / 2 + band];
    const y = STREET_Y + sill + high / 2;
    const out = 0.012;
    this.out.face(
      [x - tx * w + nx * out, y - h, z - tz * w + nz * out, x + tx * w + nx * out, y - h, z + tz * w + nz * out, x + tx * w + nx * out, y + h, z + tz * w + nz * out, x - tx * w + nx * out, y + h, z - tz * w + nz * out],
      [nx, 0, nz],
      paint,
      [-w, -h, w, -h, w, h, -w, h],
    );
    return true;
  }

  lamp(u: number, v: number, nu: number, nv: number, lamp: Omit<Lamp, "x" | "z" | "nx" | "nz">): void {
    const [x, z] = this.at(u, v);
    const [nx, nz] = this.toward(nu, nv);
    this.lamps.push({ x, z, nx, nz, ...lamp });
  }

  /* Roofs */

  /** One slope that falls along (du, dv). Its tiles lie in rows across the fall. */
  private slope(corners: readonly number[], du: number, dv: number, pitch: number, paint: Ink): void {
    const long = Math.hypot(1, pitch);
    const uv: number[] = [];
    for (let i = 0; i < corners.length; i += 3) uv.push(corners[i] * dv + corners[i + 2] * du, (corners[i + 1] * long) / pitch);
    // From the ground's far part no camera sees over a ridge.
    if (this.level === 3 && this.lot.far > 150 && !this.seen(corners[0], corners[2], du, dv)) return;
    this.face(corners, [(du * pitch) / long, 1 / long, (dv * pitch) / long], paint, uv);
  }

  private tiles({ tiles, seed, flatTiles }: RoofLook, cap = false): Ink {
    return ink(SURFACE.tiles, cap ? tiles.clone().multiply(CAP) : tiles, { seed, code: cap ? 1 : 0, extra: flatTiles ? 1 : 0 });
  }

  /** The edge of a roof: ends of tiles over a board with a gutter. From (u0, v0) to (u1, v1). */
  private edge(a: readonly [number, number, number], b: readonly [number, number, number], nu: number, nv: number, look: RoofLook, rake = false): void {
    if (this.level === 3 || !this.seen((a[0] + b[0]) / 2, (a[2] + b[2]) / 2, nu, nv)) return;
    const paint = ink(SURFACE.eave, look.fascia, { seed: look.seed, code: rake ? 1 : 0, pane: inPane(look.tiles), extra: look.flatTiles ? 1 : 0 });
    const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const [low, up] = [0.2, 0.075];
    this.face([a[0], a[1] - low, a[2], b[0], b[1] - low, b[2], b[0], b[1] + up, b[2], a[0], a[1] + up, a[2]], [nu, 0, nv], paint, [0, 0, long, 0, long, low + up, 0, low + up]);
  }

  /** Round tiles over a ridge or a hip. */
  private cap(a: readonly [number, number, number], b: readonly [number, number, number], pitch: number, look: RoofLook): void {
    if (this.level === 3) return;
    const paint = this.tiles(look, true);
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const flat = Math.hypot(dx, dz);
    const long = Math.hypot(flat, b[1] - a[1]);
    const [px, pz] = [-dz / flat, dx / flat];
    const [half, up, down] = [0.16, 0.12, 0.05 - pitch * 0.12];
    for (const s of [1, -1]) {
      const [ox, oz] = [px * half * s, pz * half * s];
      this.face(
        [a[0], a[1] + up, a[2], b[0], b[1] + up, b[2], b[0] + ox, b[1] + down, b[2] + oz, a[0] + ox, a[1] + down, a[2] + oz],
        [px * s * 0.6, 0.8, pz * s * 0.6],
        paint,
        [0, 0, 0, long, 0.18, long, 0.18, 0],
      );
    }
  }

  /** The boards under the eaves: one flat face, whose middle nobody sees behind the walls. */
  private eaves(rect: Rect, y: number, look: RoofLook): void {
    this.soffit(rect, y - 0.19, ink(SURFACE.plain, look.fascia, { code: PATTERN.planks, seed: look.seed }));
  }

  /** Names the form of a roof over a rectangle that reaches to its eaves. */
  private form({ u, v }: Rect, y: Span, alongU: boolean, hip: number): void {
    const [x0, z0] = this.at(u[0], v[0]);
    const [x1, z1] = this.at(u[1], v[1]);
    this.out.roof({ x: [Math.min(x0, x1), Math.max(x0, x1)], y: [STREET_Y + y[0], STREET_Y + y[1]], z: [Math.min(z0, z1), Math.max(z0, z1)], along: alongU ? "x" : "z", hip });
  }

  /** A hip roof with eaves over walls that end at height `y`, its ridge along the longer side. Returns the ridge's height. */
  hip({ u, v }: Rect, y: number, look: RoofLook, eave = EAVE): number {
    const { pitch } = look;
    const [a0, a1, b0, b1] = [u[0] - eave, u[1] + eave, v[0] - eave, v[1] + eave];
    const half = Math.min(a1 - a0, b1 - b0) / 2;
    const top = y + half * pitch;
    const alongU = a1 - a0 > b1 - b0;
    const [mu, mv] = [(a0 + a1) / 2, (b0 + b1) / 2];
    const p: V3 = alongU ? [a0 + half, top, mv] : [mu, top, b0 + half];
    const q: V3 = alongU ? [a1 - half, top, mv] : [mu, top, b1 - half];
    const paint = this.tiles(look);
    if (alongU) {
      this.slope([a0, y, b0, a1, y, b0, ...q, ...p], 0, -1, pitch, paint);
      this.slope([a0, y, b1, a1, y, b1, ...q, ...p], 0, 1, pitch, paint);
      this.slope([a0, y, b0, a0, y, b1, ...p], -1, 0, pitch, paint);
      this.slope([a1, y, b0, a1, y, b1, ...q], 1, 0, pitch, paint);
    } else {
      this.slope([a0, y, b0, a0, y, b1, ...q, ...p], -1, 0, pitch, paint);
      this.slope([a1, y, b0, a1, y, b1, ...q, ...p], 1, 0, pitch, paint);
      this.slope([a0, y, b0, a1, y, b0, ...p], 0, -1, pitch, paint);
      this.slope([a0, y, b1, a1, y, b1, ...q], 0, 1, pitch, paint);
    }
    this.edge([a0, y, b0], [a1, y, b0], 0, -1, look);
    this.edge([a0, y, b1], [a1, y, b1], 0, 1, look);
    this.edge([a0, y, b0], [a0, y, b1], -1, 0, look);
    this.edge([a1, y, b0], [a1, y, b1], 1, 0, look);
    if (Math.hypot(p[0] - q[0], p[2] - q[2]) > 0.2) this.cap(p, q, pitch, look);
    for (const [cu, cv, end] of [
      [a0, b0, p],
      [alongU ? a0 : a1, alongU ? b1 : b0, p],
      [alongU ? a1 : a0, alongU ? b0 : b1, q],
      [a1, b1, q],
    ] as const)
      this.cap([cu, y, cv], end, pitch * 0.71, look);
    this.eaves({ u: [a0, a1], v: [b0, b1] }, y, look);
    this.form({ u: [a0, a1], v: [b0, b1] }, [y, top], alongU, half);
    this.raise({ u, v }, y + half * pitch * 0.5);
    const third = half * 0.62;
    this.raise({ u: [a0 + third, a1 - third], v: [b0 + third, b1 - third] }, y + half * pitch * 0.85);
    return top;
  }

  /** A roof with two slopes and a wall under each end. `along` is the way of its ridge. */
  gable({ u, v }: Rect, y: number, along: "u" | "v", look: RoofLook, wall: Ink, ends: readonly [boolean, boolean] = [true, true]): number {
    const { pitch } = look;
    const [low, high] = along === "u" ? v : u;
    const [from, to] = along === "u" ? [u[0] - (ends[0] ? RAKE : 0), u[1] + (ends[1] ? RAKE : 0)] : [v[0] - (ends[0] ? RAKE : 0), v[1] + (ends[1] ? RAKE : 0)];
    const middle = (low + high) / 2;
    const half = (high - low) / 2 + EAVE;
    const top = y + half * pitch;
    /** A place by its way along the ridge and across it. */
    const p = (a: number, h: number, c: number): [number, number, number] => (along === "u" ? [a, h, c] : [c, h, a]);
    const paint = this.tiles(look);
    for (const s of [-1, 1]) {
      const edge = middle + s * half;
      const [du, dv] = along === "u" ? [0, s] : [s, 0];
      this.slope([...p(from, y, edge), ...p(to, y, edge), ...p(to, top, middle), ...p(from, top, middle)], du, dv, pitch, paint);
      this.edge(p(from, y, edge), p(to, y, edge), du, dv, look);
      for (const [k, a] of [from, to].entries()) {
        if (!ends[k]) continue;
        const [nu, nv] = along === "u" ? [k ? 1 : -1, 0] : [0, k ? 1 : -1];
        this.edge(p(a, y, edge), p(a, top, middle), nu, nv, look, true);
      }
    }
    this.cap(p(from, top, middle), p(to, top, middle), pitch, look);
    const [w0, w1] = along === "u" ? u : v;
    for (const [k, a] of [w0, w1].entries()) {
      if (!ends[k]) continue;
      const [nu, nv] = along === "u" ? [k ? 1 : -1, 0] : [0, k ? 1 : -1];
      const [c0, c1] = [middle - half + EAVE, middle + half - EAVE];
      if (!this.seen(along === "u" ? a : middle, along === "u" ? middle : a, nu, nv)) continue;
      const shoulder = y + EAVE * pitch;
      this.face([...p(a, y, c0), ...p(a, y, c1), ...p(a, shoulder, c1), ...p(a, top, middle), ...p(a, shoulder, c0)], [nu, 0, nv], wall, [c0, y, c1, y, c1, shoulder, middle, top, c0, shoulder]);
    }
    const under: Rect = along === "u" ? { u: [from, to], v: [middle - half, middle + half] } : { u: [middle - half, middle + half], v: [from, to] };
    this.eaves(along === "u" ? { u, v: under.v } : { u: under.u, v }, y, look);
    this.form(under, [y, top], along === "u", 0);
    this.raise({ u, v }, y + half * pitch * 0.5);
    this.raise(along === "u" ? { u, v: [middle - half * 0.5, middle + half * 0.5] } : { u: [middle - half * 0.5, middle + half * 0.5], v }, y + half * pitch * 0.85);
    return top;
  }

  /** One slope that leans on a wall behind it and falls to the front or the back. */
  shed({ u, v }: Rect, y: number, side: "front" | "back", look: RoofLook): void {
    const { pitch } = look;
    const s = side === "front" ? -1 : 1;
    const [edge, wall] = side === "front" ? v : [v[1], v[0]];
    const top = y + Math.abs(wall - edge) * pitch;
    const [a0, a1] = [u[0] - 0.2, u[1] + 0.2];
    this.slope([a0, y, edge, a1, y, edge, a1, top, wall, a0, top, wall], 0, s, pitch, this.tiles(look));
    this.eaves({ u, v }, y, look);
    this.edge([a0, y, edge], [a1, y, edge], 0, s, look);
    this.edge([a0, y, edge], [a0, top, wall], -1, 0, look, true);
    this.edge([a1, y, edge], [a1, top, wall], 1, 0, look, true);
  }

  /**
   * One fold of a roof like folded paper: two thin plates from the low edges to a crest in the middle, with glass
   * under them where the rooms end. `sides` says which low edge has no other fold beside it.
   */
  fold({ u, v }: Rect, [low, crest]: Span, { lid, edge, glass, wall, sides }: { lid: Ink; edge: Ink; glass: Ink; wall: Span; sides: readonly [boolean, boolean] }): void {
    const thick = 0.16;
    const middle = (u[0] + u[1]) / 2;
    const half = middle - u[0];
    const rise = crest - low;
    const long = Math.hypot(half, rise);
    for (const [k, from] of u.entries()) {
      const s = k ? 1 : -1;
      this.face([from, low, v[0], middle, crest, v[0], middle, crest, v[1], from, low, v[1]], [(s * rise) / long, half / long, 0], lid, [0, v[0], long, v[0], long, v[1], 0, v[1]]);
      if (this.level < 3)
        for (const [n, end] of [[-1, v[0]], [1, v[1]]] as const)
          this.face([from, low - thick, end, middle, crest - thick, end, middle, crest, end, from, low, end], [0, 0, n], edge, [0, 0, long, 0, long, thick, 0, thick]);
      if (this.level === 1)
        for (const [a, b] of [[v[0], wall[0]], [wall[1], v[1]]])
          this.face([from, low - thick, a, middle, crest - thick, a, middle, crest - thick, b, from, low - thick, b], [(-s * rise) / long, -half / long, 0], edge, [0, a, long, a, long, b, 0, b]);
      if (sides[k]) this.wall(k ? "right" : "left", from, v, [low - thick, low], edge);
    }
    for (const [n, plane] of [[-1, wall[0]], [1, wall[1]]] as const)
      this.face([u[0], low - thick, plane, u[1], low - thick, plane, middle, crest - thick, plane], [0, 0, n], glass, [u[0], 0, u[1], 0, middle, rise]);
    this.form({ u, v }, [low, crest], false, 0);
  }

  /** A flat roof behind a low wall with a cap. `y` is the top of the wall. */
  parapet({ u, v }: Rect, y: number, wall: Ink, cap: Ink, roof: Ink): void {
    const [thick, deep] = [0.24, 0.4];
    this.patch({ u, v }, y - deep, roof);
    const [iu, iv]: [Span, Span] = [[u[0] + thick, u[1] - thick], [v[0] + thick, v[1] - thick]];
    this.wall("back", v[0] + thick, iu, [y - deep, y], wall);
    this.wall("front", v[1] - thick, iu, [y - deep, y], wall);
    this.wall("right", u[0] + thick, iv, [y - deep, y], wall);
    this.wall("left", u[1] - thick, iv, [y - deep, y], wall);
    const o = 0.05;
    const inner = thick + 0.03;
    for (const [a, b] of [
      [[u[0] - o, u[1] + o], [v[0] - o, v[0] + inner]],
      [[u[0] - o, u[1] + o], [v[1] - inner, v[1] + o]],
      [[u[0] - o, u[0] + inner], [v[0] + inner, v[1] - inner]],
      [[u[1] - inner, u[1] + o], [v[0] + inner, v[1] - inner]],
    ] as [Span, Span][])
      this.box({ u: a, v: b }, [y - 0.09, y + 0.05], cap);
    this.raise({ u, v }, y);
  }

  /** An air conditioner or a cooler on a roof or beside a wall. */
  machine(u: number, v: number, y: number, size: number, high: number, color: Color, seed: number): void {
    const half = size / 2;
    const rect: Rect = { u: [u - half, u + half], v: [v - half, v + half] };
    this.box(rect, [y, y + high], ink(SURFACE.plain, color, { code: PATTERN.grille, seed }), ink(SURFACE.plain, color, { code: PATTERN.fan, seed, pane: [size / PANE, size / PANE, 0, 0] }));
  }
}
