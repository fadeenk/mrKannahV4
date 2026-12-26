import { CLAYS, CourtGarden, TERRACOTTA } from "./court-garden.ts";
import { add, arcOf, Color, Face, PART, spread, sub, unit, type CourtWriter, type Hole, type P2, type P3, type Paint } from "./court-writer.ts";

/** The pieces that the Spanish court is built of: roofs of round tiles, windows, arches, railings and lanterns. */

const hex = (c: string): Color => new Color(c);
const tint = (color: string): Paint => ({ part: PART.stucco, color: hex(color) });

/** Colours of the lime wash. */
export const LIME = tint("#e3d4bb");
export const SAND = tint("#d8bd97");
export const ROSE = tint("#d3a58a");
export const OCHRE = tint("#d2a765");
export const STONE = tint("#cdbda2");
export const WOOD: Paint = { part: PART.wood, color: new Color(0.125, 0.062, 0.031) };
export const DOOR: Paint = { part: PART.wood, color: new Color(0.16, 0.07, 0.03) };
export const TEAL: Paint = { part: PART.wood, color: hex("#3c6a66") };
export const SAGE: Paint = { part: PART.wood, color: hex("#6b7a5c") };
export const IRON: Paint = { part: PART.plain, color: new Color(0.028, 0.026, 0.026) };
export const BRONZE: Paint = { part: PART.plain, color: new Color(0.17, 0.1, 0.035) };
/** Painted tiles. `use` picks the pattern: 0 a star, 1 arcs that close to rounds, 2 a chequer, 3 one sea-green glaze. */
export const TILES: Paint = { part: PART.tile, color: new Color(1, 1, 1) };
export const ARCS: Paint = { ...TILES, use: 1 };
export const CHEQUER: Paint = { ...TILES, use: 2 };
export const GLAZE: Paint = { ...TILES, use: 3 };
export const PAVING: Paint = { part: PART.clay, color: new Color(1, 1, 1), use: 1 };
export const PATIO: Paint = { part: PART.clay, color: new Color(1, 0.97, 0.92), use: 2 };
/** The open ends of a row of round tiles, seen from the front: one sheet from which the material cuts them. */
export const MOUTHS: Paint = { part: PART.mouth, color: new Color(1, 1, 1) };
const DARK: Paint = { part: PART.plain, color: new Color(0.03, 0.018, 0.012) };
/** The channels between the round tiles. */
const CHANNEL: Paint = { part: PART.clay, color: new Color(0.5, 0.46, 0.44), use: 1, open: 0.7 };
const GLOW: Paint = { part: PART.lamp, color: new Color(1, 0.62, 0.28) };

const TILE = { pitch: 0.24, course: 0.36, radius: 0.1 } as const;
/** How far over the bed of a roof its tiles stop the drone. */
const OVER_BED = 0.09;

/** A lamp that throws light on what stands round it. `reach` is where its light ends, metres. */
export type Lamp = { at: P3; power: number; reach: number };

/** A box of ground, metres. */
type Ground = { readonly x: P2; readonly z: P2 };

/** The parts of a line that lie outside a house, as shares of its length. They end a little inside the walls. */
export function outside(from: P3, to: P3, house?: Ground): P2[] {
  if (!house) return [[0, 1]];
  let [enter, leave] = [0, 1];
  for (const [a, b, [low, high]] of [[from[0], to[0], house.x], [from[2], to[2], house.z]] as const) {
    const way = b - a;
    if (Math.abs(way) < 1e-6) {
      if (a <= low || a >= high) return [[0, 1]];
      continue;
    }
    const [p, q] = [(low + 0.08 - a) / way, (high - 0.08 - a) / way];
    enter = Math.max(enter, Math.min(p, q));
    leave = Math.min(leave, Math.max(p, q));
  }
  if (enter >= leave) return [[0, 1]];
  return ([[0, enter], [leave, 1]] as P2[]).filter(([a, b]) => b - a > 1e-3);
}

export type RoofPlane = {
  /** The edge of the roof, along the face it hangs from. */
  face: Face;
  u0: number;
  u1: number;
  /** How far the edge hangs out from the face, and how high it lies. */
  out: number;
  y: number;
  /** Metres from the edge to the ridge, seen from above, and the rise of one metre. */
  run: number;
  slope: number;
  /** Where another side of the roof cuts it at 45 degrees. */
  hipLeft?: boolean;
  hipRight?: boolean;
  /** A higher house that stands in this roof: no tile lies inside its walls. */
  around?: Ground;
  /** The first row at the edge is tiles by themselves, with their thickness, for what the drone comes close to. */
  fine?: boolean;
};

export type Panes = {
  deep?: number;
  /** Rows of panes. */
  bars?: number;
  sill?: boolean;
  frame?: Paint;
  /** The share of such windows with someone at home. */
  lit?: number;
  /** A door has a wooden panel at its foot. */
  door?: boolean;
  /** On a side that one passes at some distance: only the fronts of its bars are drawn. */
  plain?: boolean;
};

export class CourtParts {
  readonly lamps: Lamp[] = [];
  readonly w: CourtWriter;
  readonly rnd: () => number;
  readonly garden: CourtGarden;

  constructor(w: CourtWriter, rnd: () => number) {
    this.w = w;
    this.rnd = rnd;
    this.garden = new CourtGarden(w, rnd);
  }

  pick<T>(from: readonly T[]): T {
    return this.garden.pick(from);
  }

  // ------------------------------------------------------------------ roofs

  /** One side of a roof of round clay tiles, with the channels between them. */
  roof({ face, u0, u1, out, y, run, slope, hipLeft = false, hipRight = false, fine = false, around }: RoofPlane): void {
    const { w, rnd } = this;
    const at = (u: number, back: number, lift = 0): P3 => face.at(u, y + back * slope + lift, out - back);
    const up = unit(face.dir(0, 1, slope));
    const long = Math.hypot(1, slope);
    const columns = Math.round((u1 - u0) / TILE.pitch);
    const pitch = (u1 - u0) / columns;
    const top = (u: number): number => Math.min(run, hipLeft ? u - u0 : run, hipRight ? u1 - u : run);
    const [a, b] = [u0 + (hipLeft ? run : 0), u1 - (hipRight ? run : 0)];
    const outline = (lift: number): P3[] => {
      const flat = [at(u0, 0, lift), at(u1, 0, lift)];
      return a < b ? [...flat, at(b, run, lift), at(a, run, lift)] : [...flat, at((u0 + u1) / 2, (u1 - u0) / 2, lift)];
    };
    w.stop(outline(OVER_BED));
    w.stop([face.at(u0, y - 0.05, out), face.at(u1, y - 0.05, out), face.at(u1, y + OVER_BED, out), face.at(u0, y + OVER_BED, out)]);
    w.soft(() => {
      const bed = outline(0);
      w.poly(bed, up, CHANNEL, bed.map((_, i): P2 => [i < 2 ? i * columns : columns / 2, i < 2 ? 0 : (run * long) / TILE.course]));
      const shift = Math.floor(rnd() * 40) * 31;
      const paint: Paint = { part: PART.clay, color: CLAYS[0], use: 1, seed: rnd() };
      for (let c = 0; c < columns; c++) {
        const u = u0 + (c + 0.5) * pitch;
        const reach = top(u) * long;
        if (reach < 0.12) continue;
        const column = c + shift;
        // A short rest over the first tile belongs to that tile.
        const first = fine && reach < TILE.course + 0.14 ? reach : TILE.course + 0.05;
        const free = outside(at(u, 0), at(u, reach / long), around);
        if (fine && free[0]?.[0] === 0) {
          const [low, high] = [at(u, -0.05, 0.034), at(u, Math.min(reach, first) / long, 0.012)];
          w.barrel(low, high, up, TILE.radius + 0.006, TILE.radius - 0.008, 5, paint, { column, from: 0.06, to: 0.94 });
        }
        for (const [a_, b_] of free) {
          const from = a_ > 0 ? a_ * reach : fine ? first - 0.08 : -0.04 * long;
          const to = b_ * reach;
          if (to - from > 0.06) w.barrel(at(u, from / long, 0.016), at(u, to / long, 0.016), up, TILE.radius, TILE.radius, 3, paint, { column, from: fine && !a_ ? 1.06 : from / TILE.course, to: to / TILE.course });
        }
      }
      const [back, lift] = fine ? [-0.05, 0.034] : [-0.04, 0.016];
      const top_ = (u: number): P3 => add(at(u, back, lift), up, 0.106);
      w.poly([at(u0, back, lift), at(u1, back, lift), top_(u1), top_(u0)], unit(face.dir(0, -slope, 1)), { ...MOUTHS, seed: paint.seed }, [[shift, 0], [shift + columns, 0], [shift + columns, 1], [shift, 1]]);
      // The lower lip of the channels.
      face.box(u0, u1, y - 0.055, y + 0.004, out - 0.05, out, { ...TERRACOTTA, open: 0.8 }, "btlr");
    });
  }

  /** Round tiles over a ridge or a hip, from its low end to its high one. */
  ridge(from: P3, to: P3, fine = false, around?: Ground): void {
    const { w, rnd } = this;
    const free = outside(from, to, around);
    if (free.length !== 1 || free[0][0] || free[0][1] < 1) {
      const way = sub(to, from);
      for (const [a, b] of free) this.ridge(add(from, way, a), add(from, way, b), fine);
      return;
    }
    const way = sub(to, from);
    const long = Math.hypot(...way);
    const pieces = fine ? Math.ceil(long / 0.42) : 1;
    // Tiles that lie over each other rise at their low end.
    const low = fine ? 0.055 : 0.03;
    w.soft(() => {
      for (let i = 0; i < pieces; i++) {
        const [a, b] = [add(from, way, i / pieces), add(from, way, Math.min(1, (i + 1.1) / pieces))];
        const paint: Paint = { part: PART.clay, color: fine ? this.pick(CLAYS) : CLAYS[1], seed: rnd(), use: fine ? 0 : 1 };
        w.barrel(add(a, [0, low, 0]), add(b, [0, fine ? 0.012 : 0.03, 0]), [0, 1, 0], 0.135, fine ? 0.115 : 0.135, fine ? 5 : 4, paint, { column: 3, from: 0, to: fine ? 1 : long / 0.42 });
        if (fine && !i) w.barrelEnd(add(a, [0, low, 0]), add(b, [0, 0.012, 0]), [0, 1, 0], 0.135, 0.016, 5, paint, DARK);
      }
    });
  }

  /** What one sees under the edge of a roof: boards, rafters, and the beam on the `wall` that they lie on. */
  eave(face: Face, u0: number, u1: number, out: number, y: number, slope: number, gap = 0.6, from = 0, wall: P2 = [u0, u1]): void {
    const { w } = this;
    const low = (o: number): number => y - 0.05 + (out - o) * slope;
    w.poly([face.at(u0, low(from), from), face.at(u1, low(from), from), face.at(u1, low(out), out), face.at(u0, low(out), out)], face.dir(0, -1, 0), { ...WOOD, open: 0.7 }, [[0, 0], [u1 - u0, 0], [u1 - u0, out], [0, out]]);
    const [h, e] = [0.11, out - 0.035];
    face.rect(wall[0] - 0.02, wall[1] + 0.02, y - 0.1, low(from), from + 0.02, { ...WOOD, open: 0.7 });
    w.soft(() => {
      for (const u of spread(u0 + 0.14, u1 - 0.14, gap)) {
        const [foot, nose] = [low(from) - h, low(e) - h * 0.8];
        w.poly([face.at(u - 0.045, nose, e), face.at(u + 0.045, nose, e), face.at(u + 0.045, low(e), e), face.at(u - 0.045, low(e), e)], face.dir(0, 0, 1), WOOD);
        w.poly([face.at(u - 0.045, foot, from), face.at(u + 0.045, foot, from), face.at(u + 0.045, nose, e), face.at(u - 0.045, nose, e)], face.dir(0, -1, 0), WOOD, [[0, 0], [0.09, 0], [0.09, out], [0, out]]);
        for (const s of [-1, 1]) w.poly([face.at(u + s * 0.045, foot, from), face.at(u + s * 0.045, nose, e), face.at(u + s * 0.045, low(e), e), face.at(u + s * 0.045, low(from), from)], face.dir(s, 0, 0), WOOD, [[0, 0], [0, out], [0.1, out], [0.1, 0]]);
      }
    });
  }

  /**
   * A roof with four sides over a box of ground. `y` is the height of its edge. `fine` names the sides whose edge has
   * real tiles: f and b for +Z and -Z, r and l for +X and -X; `bare` the side where it runs straight into a higher
   * house, and `around` a higher house that stands in it.
   */
  hipRoof(x: P2, z: P2, y: number, slope: number, out: number, fine = "", bare = "", around?: Ground): number {
    const { w } = this;
    const [x0, x1, z0, z1] = [x[0], x[1], z[0], z[1]];
    const half = Math.min(x1 - x0, z1 - z0) / 2 + out;
    const top = y + half * slope;
    const sides: [string, Face, P2][] = [
      ["f", new Face(w, "front", z1), [x0, x1]],
      ["b", new Face(w, "back", z0), [-x1, -x0]],
      ["r", new Face(w, "left", x1), [-z1, -z0]],
      ["l", new Face(w, "right", x0), [z0, z1]],
    ];
    // Which side stands at the left and the right end of each.
    const beside: Record<string, string> = { f: "lr", b: "rl", r: "fb", l: "bf" };
    for (const [name, face, u] of sides) {
      if (name === bare) continue;
      const [hipLeft, hipRight] = [beside[name][0] !== bare, beside[name][1] !== bare];
      const [u0, u1] = [u[0] - (hipLeft ? out : 0), u[1] + (hipRight ? out : 0)];
      this.roof({ face, u0, u1, out, y, run: half, slope, hipLeft, hipRight, fine: fine.includes(name), around });
      this.eave(face, u0, u1, out, y, slope, fine.includes(name) ? 0.55 : 0.9, 0, u);
    }
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    const wide = x1 - x0 > z1 - z0;
    const [low, high] = [bare === (wide ? "l" : "b"), bare === (wide ? "r" : "f")];
    const p: P3 = wide ? [low ? x0 : x0 - out + half, top, cz] : [cx, top, low ? z0 : z0 - out + half];
    const q: P3 = wide ? [high ? x1 : x1 + out - half, top, cz] : [cx, top, high ? z1 : z1 + out - half];
    const near = fine.length > 3;
    if (Math.hypot(...sub(p, q)) > 0.3) this.ridge(p, q, near, around);
    // The first tile of a hip lies on those of both sides and does not hang into their mouths.
    const hip = (corner: P3, end: P3): void => this.ridge(add(corner, sub(end, corner), near ? 0.1 / half : 0), end, near, around);
    if (!low) {
      hip([x0 - out, y, z0 - out], p);
      hip([wide ? x0 - out : x1 + out, y, wide ? z1 + out : z0 - out], p);
    }
    if (!high) {
      hip([x1 + out, y, z1 + out], q);
      hip([wide ? x1 + out : x0 - out, y, wide ? z0 - out : z1 + out], q);
    }
    return top;
  }

  /** A whitewashed chimney with a little roof of tiles over its mouth. */
  chimney(x: number, z: number, from: number, to: number, wide = 0.42): void {
    const { w } = this;
    w.block([x - wide, x + wide], [from, to], [z - wide * 0.7, z + wide * 0.7], LIME, "u");
    w.soft(() => {
      w.block([x - wide - 0.06, x + wide + 0.06], [to - 0.16, to - 0.06], [z - wide * 0.7 - 0.06, z + wide * 0.7 + 0.06], LIME);
      for (const s of [-1, 1]) w.block([x + s * wide * 0.7 - 0.07, x + s * wide * 0.7 + 0.07], [to, to + 0.24], [z - wide * 0.6, z + wide * 0.6], LIME, "u");
      w.block([x - 0.05, x + 0.05], [to, to + 0.24], [z - wide * 0.6, z + wide * 0.6], LIME, "u");
    });
    w.stopBox([x - wide, x + wide], [to, to + 0.42], [z - wide * 0.7, z + wide * 0.7], "u");
    for (const turn of ["front", "back"] as const) {
      const face = new Face(w, turn, z);
      const m = turn === "front" ? x : -x;
      w.soft(() => {
        for (const u of spread(m - wide - 0.02, m + wide + 0.02, 0.2)) w.barrel(face.at(u, to + 0.25, wide * 0.7 + 0.1), face.at(u, to + 0.42, 0), face.dir(0, 1, 0.45), 0.095, 0.095, 3, { ...TERRACOTTA, seed: this.rnd() }, { column: 0, from: 0, to: 1 });
        w.poly([face.at(m - wide - 0.12, to + 0.24, wide * 0.7 + 0.1), face.at(m + wide + 0.12, to + 0.24, wide * 0.7 + 0.1), face.at(m + wide + 0.12, to + 0.42, 0), face.at(m - wide - 0.12, to + 0.42, 0)], face.dir(0, 0.9, 0.4), CHANNEL);
      });
    }
  }

  // ------------------------------------------------------------------ openings

  /** A window or a glass door in its hole. `floor` is the height of the room's floor, which the room behind the pane needs. */
  window(face: Face, hole: Hole, floor: number, wall: Paint, opt: Panes = {}): void {
    const { rnd, w } = this;
    const { deep = 0.22, bars = 3, sill = true, frame = WOOD, lit = 0.5, door = false, plain = false } = opt;
    const { u0, u1, y0, y1, rise } = hole;
    face.reveal(hole, deep, wall);
    const z = -deep;
    // 0 dark, 1 a lit room, 2 lit behind drawn curtains.
    const use = rnd() > lit ? 0 : rnd() < 0.62 ? 1 : 2;
    const size = new Color(((u1 - u0) / 4) ** 2, (Math.max(0, y0 - floor) / 4) ** 2, ((y1 + rise - floor) / 4) ** 2);
    const middle = (u0 + u1) / 2;
    face.fill(hole, z, { part: PART.pane, color: size, seed: rnd(), use }, (u, y) => [u - middle, y - floor]);
    const f = 0.058;
    w.soft(() => {
      const bar = (a: number, b: number, c: number, d: number, out: number, skip = "b"): void => face.box(a, b, c, d, z, z + out, frame, plain ? "blrtu" : skip);
      const foot = y0 + (door ? 0.34 : 0.075);
      bar(u0, u0 + f, y0, y1, 0.05, "bltu");
      bar(u1 - f, u1, y0, y1, 0.05, "brtu");
      bar(u0 + f, u1 - f, y0, foot, 0.05, "blru");
      if (rise > 0) {
        const line = arcOf(hole, -f);
        const outer = arcOf(hole);
        for (let i = 1; i < line.length; i++)
          w.poly([face.at(line[i - 1][0], line[i - 1][1], z + 0.05), face.at(line[i][0], line[i][1], z + 0.05), face.at(outer[i][0], outer[i][1], z + 0.05), face.at(outer[i - 1][0], outer[i - 1][1], z + 0.05)], face.dir(0, 0, 1), frame);
        bar(u0 + f, u1 - f, y1 - 0.03, y1 + 0.03, 0.06, "blr");
        bar(middle - 0.014, middle + 0.014, y1 + 0.03, y1 + rise - f, 0.03, "btu");
      } else bar(u0 + f, u1 - f, y1 - f, y1, 0.05, "blrt");
      if (u1 - u0 > 0.6) bar(middle - 0.036, middle + 0.036, foot, y1 - 0.03, 0.062, "btu");
      for (let i = 1; i < bars; i++) {
        const y = foot + ((y1 - foot) * i) / bars;
        bar(u0 + f, u1 - f, y - 0.013, y + 0.013, 0.034, "blru");
      }
      if (sill && !door) face.box(u0 - 0.09, u1 + 0.09, y0 - 0.045, y0 + 0.002, -0.02, 0.07, { ...TERRACOTTA, color: this.pick(CLAYS), seed: rnd() }, "b");
    });
  }

  /** Wooden shutters that stand open against the wall. The material draws their slats. */
  shutters(face: Face, { u0, u1, y0, y1 }: Hole, paint: Paint, gap = 0.04): void {
    const wide = (u1 - u0) / 2;
    this.w.soft(() => {
      for (const [a, b] of [[u0 - gap - wide, u0 - gap], [u1 + gap, u1 + gap + wide]]) {
        face.box(a, b, y0, y1, 0.012, 0.05, paint, "bfu");
        const [h, t] = [(b - a) / 2, (y1 - y0) / 2];
        face.rect(a, b, y0, y1, 0.05, { ...paint, part: PART.louver, use: Math.round(t * 100), wide: Math.round(h * 200), seed: this.rnd() }, [[-h, -t], [h, -t], [h, t], [-h, t]]);
      }
    });
  }

  /** An iron grille before a window near the ground. */
  grille(face: Face, { u0, u1, y0, y1 }: Hole): void {
    const [a, b, c, d] = [u0 - 0.05, u1 + 0.05, y0 - 0.03, y1 + 0.03];
    this.w.soft(() => {
      for (const u of spread(a, b, 0.13)) this.w.wire(face.at(u, c, 0.058), face.at(u, d, 0.058), 0.008, IRON);
      for (const y of spread(c + 0.12, d - 0.12, 0.5)) face.box(a, b, y - 0.012, y + 0.012, 0.054, 0.062, IRON, "blr");
    });
    this.w.stop([face.at(a, c, 0.06), face.at(b, c, 0.06), face.at(b, d, 0.06), face.at(a, d, 0.06)]);
  }

  /** A framed square of painted tiles set in a wall. */
  plaque(face: Face, u: number, y: number, r: number, paint = TILES): void {
    face.tiles(u - r, u + r, y - r, y + r, 0.014, paint);
    this.w.soft(() => {
      for (const [a, b, c, d] of [[u - r - 0.05, u + r + 0.05, y + r, y + r + 0.05], [u - r - 0.05, u + r + 0.05, y - r - 0.05, y - r], [u - r - 0.05, u - r, y - r, y + r], [u + r, u + r + 0.05, y - r, y + r]]) face.box(a, b, c, d, 0, 0.03, STONE);
    });
  }

  // ------------------------------------------------------------------ balconies

  /** An iron railing from post to post: upright bars between two flat ones. */
  rail(from: P3, to: P3, tall = 1.03, wave = true): void {
    const { w } = this;
    const way = sub(to, from);
    const long = Math.hypot(...way);
    const alongX = Math.abs(way[0]) > Math.abs(way[2]);
    const face = alongX ? new Face(w, "front", from[2]) : new Face(w, "left", from[0]);
    const [u0, u1] = alongX ? [Math.min(from[0], to[0]), Math.max(from[0], to[0])] : [Math.min(-from[2], -to[2]), Math.max(-from[2], -to[2])];
    const y = from[1];
    w.stop([face.at(u0, y, 0), face.at(u1, y, 0), face.at(u1, y + tall, 0), face.at(u0, y + tall, 0)]);
    w.soft(() => {
      const along = (h: number, r: number, over = 0): void => w.wire(face.at(u0 - over, y + h, 0), face.at(u1 + over, y + h, 0), r, IRON);
      along(tall - 0.02, 0.02, 0.02);
      for (const h of [0.1, tall - 0.15]) along(h, 0.009);
      const count = Math.max(1, Math.round(long / 0.12));
      for (let i = 0; i <= count; i++) {
        const u = u0 + ((u1 - u0) * i) / count;
        const post = i % 8 === 0 || i === count;
        w.wire(face.at(u, y, 0), face.at(u, y + tall - 0.02, 0), post ? 0.013 : 0.0065, IRON);
        if (wave && i % 2 && !post) w.wire(face.at(u, y + 0.485, 0), face.at(u, y + 0.545, 0), 0.016, IRON);
      }
    });
  }

  /** Scrolled brackets of stone that carry a balcony. `y` is its underside. */
  brackets(face: Face, places: readonly number[], y: number, out: number, paint: Paint, half = 0.075, high = 0.62): void {
    const steps = 3;
    const curve = (o0: number, y0: number, o1: number, y1: number, hollow: boolean): P2[] =>
      Array.from({ length: steps + 1 }, (_, i) => {
        const a = (i / steps) * (Math.PI / 2);
        return hollow ? [o0 + (o1 - o0) * (1 - Math.cos(a)), y0 + (y1 - y0) * Math.sin(a)] : [o0 + (o1 - o0) * Math.sin(a), y0 + (y1 - y0) * (1 - Math.cos(a))];
      });
    const k = high / 0.62;
    const line: P2[] = [[0, y - high], ...curve(0, y - 0.6 * k, out * 0.42, y - 0.36 * k, false), ...curve(out * 0.42, y - 0.33 * k, out, y - 0.1 * k, true).slice(1), [out, y], [0, y]];
    this.w.soft(() => {
      for (const u of places) face.prism(line, u - half, u + half, paint);
    });
  }

  /** A balcony with a tiled edge, an iron railing and flowers. */
  balcony(face: Face, u0: number, u1: number, y: number, out: number, wall: Paint, inset = 0.3): void {
    const { rnd, garden } = this;
    face.box(u0, u1, y - 0.2, y - 0.03, 0, out, { ...wall, open: 0.9 });
    face.tiles(u0, u1, y - 0.18, y - 0.03, out + 0.012, TILES);
    face.box(u0 - 0.014, u1 + 0.014, y - 0.03, y, 0, out + 0.03, PAVING, "bu", [[0, 0], [(u1 - u0) / 0.3, 0], [(u1 - u0) / 0.3, 0.5], [0, 0.5]]);
    this.brackets(face, [u0 + inset, u1 - inset], y - 0.2, out * 0.66, wall);
    const [a, b, z] = [u0 + 0.05, u1 - 0.05, out - 0.05];
    this.rail(face.at(a, y, z), face.at(b, y, z));
    for (const u of [a, b]) this.rail(face.at(u, y, 0.02), face.at(u, y, z), 1.03, false);
    const wide = Math.min(1.1, (b - a) * 0.45);
    const from = a + 0.08 + rnd() * (b - a - wide - 0.16);
    garden.trough(face, from, from + wide, y + 0.62, out - 0.03);
  }

  // ------------------------------------------------------------------ light

  lamp(at: P3, power: number, reach: number): void {
    this.lamps.push({ at, power: power * 2.4, reach: reach * 1.2 });
  }

  /** A lantern on a bent arm, and the light it throws. */
  lantern(face: Face, u: number, y: number, power = 7, reach = 4, size = 1): void {
    const { w } = this;
    const p = (du: number, dy: number, o: number): P3 => face.at(u + du * size, y + dy * size, o * size);
    w.soft(() => {
      face.box(u - 0.035 * size, u + 0.035 * size, y - 0.06 * size, y + 0.16 * size, 0, 0.014, IRON);
      w.tube([p(0, 0.1, 0.01), p(0, 0.2, 0.08), p(0, 0.22, 0.17), p(0, 0.17, 0.22), p(0, 0.13, 0.22)], 0.009 * size, 4, IRON);
    });
    this.body(p(0, 0, 0.22), size);
    this.lamp(face.at(u, y - 0.05, 0.3 * size + 0.12), power, reach);
  }

  /** The body of a lantern with its glowing panes; `at` is under its roof. */
  body([x, y, z]: P3, s = 1, chain = 0): void {
    const { w } = this;
    w.soft(() => {
      if (chain) w.tube([[x, y + chain, z], [x, y + 0.14 * s, z]], 0.008, 3, IRON);
      w.lathe(x, z, [[0.012 * s, y + 0.14 * s], [0.105 * s, y + 0.042 * s], [0.02 * s, y + 0.036 * s]], 6, IRON);
      w.lathe(x, z, [[0.05 * s, y - 0.18 * s], [0.085 * s, y + 0.035 * s]], 6, GLOW);
      w.lathe(x, z, [[0.004, y - 0.235 * s], [0.06 * s, y - 0.186 * s], [0.05 * s, y - 0.17 * s]], 6, IRON);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const [c, d] = [Math.cos(a), Math.sin(a)];
        w.tube([[x + c * 0.053 * s, y - 0.18 * s, z + d * 0.053 * s], [x + c * 0.088 * s, y + 0.036 * s, z + d * 0.088 * s]], 0.0045 * s, 3, IRON);
      }
    });
  }
}
