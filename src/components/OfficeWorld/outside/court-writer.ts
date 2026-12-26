/** Gathers the faces of the Spanish court, and the simpler shape that stops the drone. */

/** What a face is made of. The material of court-material.ts reads it for each pixel. */
export const PART = { stucco: 0, tile: 1, plain: 2, pane: 3, leaves: 4, clay: 5, wood: 6, lamp: 7, earth: 8, water: 9, louver: 10, mouth: 11, wire: 12 } as const;
export type Part = (typeof PART)[keyof typeof PART];

/** Radius of the thickest wire, metres. The material turns a wire toward the viewer and keeps it a pixel wide. */
export const THICKEST = 0.05;

/** A colour as the light counts it: `#rrggbb` as a painter names it, or its three parts from 0 to 1. */
export class Color {
  readonly r: number;
  readonly g: number;
  readonly b: number;

  constructor(r: string | number, g = 0, b = 0) {
    if (typeof r === "number") {
      [this.r, this.g, this.b] = [r, g, b];
      return;
    }
    const part = (at: number): number => {
      const c = parseInt(r.slice(at, at + 2), 16) / 255;
      return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    [this.r, this.g, this.b] = [part(1), part(3), part(5)];
  }
}

/** Numbers for each vertex: place, normal, colour with its openness, cell, and part with seed, use and width; then the corners of the triangles. */
export type Drawn = { position: Float32Array<ArrayBuffer>; normal: Int8Array<ArrayBuffer>; tone: Uint8Array<ArrayBuffer>; cell: Float32Array<ArrayBuffer>; info: Uint8Array<ArrayBuffer>; index: Uint32Array<ArrayBuffer> };

export type P3 = readonly [x: number, y: number, z: number];
export type P2 = readonly [a: number, b: number];

export type Paint = {
  part: Part;
  color: Color;
  /** 0 to 1, different for each thing. */
  seed?: number;
  /**
   * A pane: who is at home. Clay: 1 has a joint at every whole number of its cells, 2 also has small painted tiles at
   * every second corner. Tile: which pattern is painted on it. A shutter: half its
   * height in centimetres. A wire: 1 is falling water.
   */
  use?: number;
  /** How much of the light of the sky reaches it, beyond what the shadow pictures know. */
  open?: number;
  /** One more small whole number: half the width of a shutter in steps of 5 mm, or of a sheet of leaves in centimetres. */
  wide?: number;
};

export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a: P3): P3 => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};

const larger = <T extends Float32Array | Int8Array | Uint8Array | Uint32Array>(old: T): T => {
  const next = new (old.constructor as new (size: number) => T)(old.length * 2);
  next.set(old);
  return next;
};

export class CourtWriter {
  private readonly ground: number;
  private position = new Float32Array(150_000 * 3);
  private normal = new Int8Array(150_000 * 4);
  private tone = new Uint8Array(150_000 * 4);
  private cell = new Float32Array(150_000 * 2);
  private info = new Uint8Array(150_000 * 4);
  private index = new Uint32Array(220_000);
  private vertices = 0;
  private corners = 0;
  /** Corners of the wires. They come last, because the page lays them half clear over what stands behind them. */
  private readonly threads: number[] = [];
  /** Three corners after another for each triangle that stops the drone. */
  private hull = new Float32Array(12_000 * 9);
  private solid = 0;
  /** The paint of the next vertices: colour, openness, part, seed, use and width. */
  private readonly brush = new Float64Array(8);
  /** While it is false, what is written does not stop the drone: things as thin as the air it keeps to every wall. */
  hard = true;
  /** While it is false, what is written only stops the drone. */
  seen = true;

  /** `ground` is the height of the street: all heights are given over it. */
  constructor(ground = 0) {
    this.ground = ground;
  }

  /** Makes room for so many more vertices and corners, and returns the number of the first vertex. */
  private room(vertices: number, corners: number): number {
    if ((this.vertices + vertices) * 3 > this.position.length) {
      this.position = larger(this.position);
      this.normal = larger(this.normal);
      this.tone = larger(this.tone);
      this.cell = larger(this.cell);
      this.info = larger(this.info);
    }
    if (this.corners + corners > this.index.length) this.index = larger(this.index);
    return this.vertices;
  }

  private dip({ part, color, seed = 0, use = 0, open = 1, wide = 0 }: Paint): void {
    const { brush } = this;
    brush[0] = Math.sqrt(color.r) * 255;
    brush[1] = Math.sqrt(color.g) * 255;
    brush[2] = Math.sqrt(color.b) * 255;
    brush[3] = open * 255;
    brush[4] = part;
    brush[5] = seed * 255;
    brush[6] = use;
    brush[7] = wide;
  }

  /** One vertex in the paint of the last `dip`. */
  private vertex(x: number, y: number, z: number, nx: number, ny: number, nz: number, c0: number, c1: number): void {
    const { brush } = this;
    const v = this.vertices++;
    this.position[v * 3] = x;
    this.position[v * 3 + 1] = y + this.ground;
    this.position[v * 3 + 2] = z;
    this.normal[v * 4] = nx * 127;
    this.normal[v * 4 + 1] = ny * 127;
    this.normal[v * 4 + 2] = nz * 127;
    this.tone[v * 4] = brush[0];
    this.tone[v * 4 + 1] = brush[1];
    this.tone[v * 4 + 2] = brush[2];
    this.tone[v * 4 + 3] = brush[3];
    this.cell[v * 2] = c0;
    this.cell[v * 2 + 1] = c1;
    this.info[v * 4] = brush[4];
    this.info[v * 4 + 1] = brush[5];
    this.info[v * 4 + 2] = brush[6];
    this.info[v * 4 + 3] = brush[7];
  }

  /** A flat or bent piece with its corners in order; `n` is one normal for all, or one for each. */
  poly(points: readonly P3[], n: P3 | readonly P3[], paint: Paint, cells?: readonly P2[]): void {
    const count = points.length;
    if (this.hard) this.stop(points);
    if (!this.seen) return;
    const first = this.room(count, count * 3);
    const one = typeof n[0] === "number";
    // The grain of wood runs along its longer side.
    const lies = paint.part === PART.wood && cells !== undefined && count > 2 && Math.abs(cells[1][0] - cells[0][0]) > Math.abs(cells[2][1] - cells[1][1]);
    this.dip(paint);
    for (let i = 0; i < count; i++) {
      const p = points[i];
      const m = (one ? n : n[i]) as P3;
      const c = cells ? cells[i] : NO_CELL;
      this.vertex(p[0], p[1], p[2], m[0], m[1], m[2], c[lies ? 1 : 0], c[lies ? 0 : 1]);
    }
    // The page turns the normal of a face that it sees from behind, so each face winds the way its normal points.
    const m = (one ? n : n[0]) as P3;
    let way = 0;
    const [x, y, z] = points[0];
    // One corner after the other, because three corners of an outline can lie on one line.
    for (let i = 2; i < count && Math.abs(way) < 1e-5; i++) {
      const [p, q] = [points[i - 1], points[i]];
      const [ux, uy, uz, vx, vy, vz] = [p[0] - x, p[1] - y, p[2] - z, q[0] - x, q[1] - y, q[2] - z];
      way += (uy * vz - uz * vy) * m[0] + (uz * vx - ux * vz) * m[1] + (ux * vy - uy * vx) * m[2];
    }
    const turned = way < 0;
    for (let i = 2; i < count; i++) {
      this.index[this.corners++] = first;
      this.index[this.corners++] = first + (turned ? i : i - 1);
      this.index[this.corners++] = first + (turned ? i - 1 : i);
    }
  }

  /** Joins the last two rows of vertices, each `sides + 1` long, into a strip. */
  private strip(first: number, sides: number): void {
    const { index } = this;
    for (let i = 0; i < sides; i++) {
      const [a, b] = [first + i, first + sides + 1 + i];
      index[this.corners++] = a;
      index[this.corners++] = b;
      index[this.corners++] = a + 1;
      index[this.corners++] = a + 1;
      index[this.corners++] = b;
      index[this.corners++] = b + 1;
    }
  }

  /** A face that only stops the drone. */
  stop(points: readonly P3[]): void {
    if (this.solid + points.length * 9 > this.hull.length) this.hull = larger(this.hull);
    const { hull, ground } = this;
    let at = this.solid;
    for (let i = 2; i < points.length; i++)
      for (let k = 0; k < 3; k++) {
        const p = points[k === 0 ? 0 : i - 2 + k];
        hull[at++] = p[0];
        hull[at++] = p[1] + ground;
        hull[at++] = p[2];
      }
    this.solid = at;
  }

  /** A box that only stops the drone. */
  stopBox(x: P2, y: P2, z: P2, skip = ""): void {
    const [hard, seen] = [this.hard, this.seen];
    this.hard = true;
    this.seen = false;
    this.block(x, y, z, NOTHING, skip);
    this.hard = hard;
    this.seen = seen;
  }

  /** Draws a part of a wall whose openings are all closed: the drone meets one flat sheet over the whole of it. */
  flat(sheet: readonly P3[], draw: () => void): void {
    this.stop(sheet);
    this.soft(draw);
  }

  /** Draws without stopping the drone. */
  soft(draw: () => void): void {
    const { hard } = this;
    this.hard = false;
    draw();
    this.hard = hard;
  }

  /** The outside of a pipe between two places, or of half of one. `turn` is how far round it goes. */
  private pipe(low: P3, high: P3, side: P3, back: P3, r0: number, r1: number, sides: number, turn: number, paint: Paint, column: number, wide: number, from: number, to: number): void {
    const first = this.room((sides + 1) * 2, sides * 6);
    this.dip(paint);
    for (let k = 0; k < 2; k++) {
      const p = k ? high : low;
      const r = k ? r1 : r0;
      for (let i = 0; i <= sides; i++) {
        const a = (turn * i) / sides;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const nx = side[0] * c + back[0] * s;
        const ny = side[1] * c + back[1] * s;
        const nz = side[2] * c + back[2] * s;
        this.vertex(p[0] + nx * r, p[1] + ny * r, p[2] + nz * r, nx, ny, nz, column + (i / sides) * wide, k ? to : from);
      }
    }
    this.strip(first, sides);
  }

  /** The side of a half pipe that lies along a line, as a clay tile does. `up` is the way its back points. */
  barrel(low: P3, high: P3, up: P3, r0: number, r1: number, sides: number, paint: Paint, cells: { column: number; from: number; to: number }): void {
    const along = unit(sub(high, low));
    const side = unit(cross(along, up));
    this.pipe(low, high, side, cross(side, along), r0, r1, sides, Math.PI, paint, cells.column + 0.01, 0.98, cells.from, cells.to);
  }

  /** The open end of such a tile: its thickness, and the dark under it. */
  barrelEnd(low: P3, high: P3, up: P3, r: number, thick: number, sides: number, paint: Paint, dark: Paint, cell: P2 = [0.5, 0.5]): void {
    const along = unit(sub(high, low));
    const side = unit(cross(along, up));
    const back = cross(side, along);
    const n: P3 = [-along[0], -along[1], -along[2]];
    const at = (a: number, size: number, deep = 0): P3 => add(add(add(low, side, Math.cos(a) * size), back, Math.sin(a) * size), along, deep);
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI, ((i + 1) / sides) * Math.PI];
      this.poly([at(a, r), at(a, r - thick), at(b, r - thick), at(b, r)], n, paint, [cell, cell, cell, cell]);
    }
    this.poly(
      Array.from({ length: sides + 1 }, (_, i) => at((i / sides) * Math.PI, r - thick, 0.05)),
      n,
      dark,
    );
  }

  /** A thin round bar between two places: one strip that the material turns toward the viewer. It never stops the drone. */
  wire(from: P3, to: P3, r: number, paint: Paint, start = 0): void {
    const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const long = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const [x, y, z] = [dx / long, dy / long, dz / long];
    const first = this.room(4, 0);
    this.dip(paint);
    this.brush[4] = PART.wire;
    this.brush[7] = Math.round((r / THICKEST) * 255);
    this.vertex(from[0], from[1], from[2], x, y, z, -1, start);
    this.vertex(from[0], from[1], from[2], x, y, z, 1, start);
    this.vertex(to[0], to[1], to[2], x, y, z, -1, start + long);
    this.vertex(to[0], to[1], to[2], x, y, z, 1, start + long);
    this.threads.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }

  /** A round bar through many places. */
  tube(points: readonly P3[], r: number, sides: number, paint: Paint): void {
    if (r < 0.03 && !this.hard) {
      let run = 0;
      points.slice(1).forEach((to, i) => {
        this.wire(points[i], to, r, paint, run);
        run += Math.hypot(...sub(to, points[i]));
      });
      return;
    }
    for (let k = 1; k < points.length; k++) {
      const [from, to] = [points[k - 1], points[k]];
      const way = sub(to, from);
      const along = unit(way);
      const side = unit(cross(along, Math.abs(along[1]) > 0.9 ? [0, 0, 1] : [0, 1, 0]));
      if (this.hard) this.stopBox([Math.min(from[0], to[0]) - r, Math.max(from[0], to[0]) + r], [Math.min(from[1], to[1]), Math.max(from[1], to[1])], [Math.min(from[2], to[2]) - r, Math.max(from[2], to[2]) + r]);
      this.pipe(from, to, side, cross(side, along), r, r, sides, Math.PI * 2, paint, 0, 0.1, 0, Math.hypot(...way));
    }
  }

  /** Turns an outline (radius, height) round an upright line. It never stops the drone: a box does that better. */
  lathe(x: number, z: number, outline: readonly P2[], sides: number, paint: Paint, turns = 1): void {
    for (let k = 1; k < outline.length; k++) {
      const [[r0, y0], [r1, y1]] = [outline[k - 1], outline[k]];
      const long = Math.hypot(r1 - r0, y1 - y0) || 1;
      const [out, up] = [(y1 - y0) / long, (r0 - r1) / long];
      const first = this.room((sides + 1) * 2, sides * 6);
      this.dip(paint);
      for (const [r, y] of [outline[k - 1], outline[k]])
        for (let i = 0; i <= sides; i++) {
          const a = (i / sides) * Math.PI * 2;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          this.vertex(x + c * r, y, z + s * r, c * out, up, s * out, i * turns, y / 0.15);
        }
      this.strip(first, sides);
    }
  }

  /** A box between two corners of space. `skip` leaves sides out: f and b for +Z and -Z, r and l for +X and -X, t, u. */
  block(x: P2, y: P2, z: P2, paint: Paint, skip = "", cell = 1): void {
    const [[x0, x1], [y0, y1], [z0, z1]] = [x, y, z];
    const side = (name: string, points: P3[], n: P3, w: number, h: number): void => {
      if (!skip.includes(name)) this.poly(points, n, paint, [[0, 0], [w / cell, 0], [w / cell, h / cell], [0, h / cell]]);
    };
    const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
    side("f", [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], [0, 0, 1], w, h);
    side("b", [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], [0, 0, -1], w, h);
    side("l", [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], [-1, 0, 0], d, h);
    side("r", [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], [1, 0, 0], d, h);
    side("t", [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], [0, 1, 0], w, d);
    side("u", [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], [0, -1, 0], w, d);
  }

  /** A floor seen from above, with cells of `cell` metres that count from the corner of the world, so that floors join. */
  floor(x: P2, z: P2, y: number, paint: Paint, cell = 0.36): void {
    const at = (a: number, b: number): P3 => [a, y, b];
    const [[x0, x1], [z0, z1]] = [x, z];
    const points = [at(x0, z1), at(x1, z1), at(x1, z0), at(x0, z0)];
    this.poly(points, [0, 1, 0], paint, points.map((p): P2 => [p[0] / cell, p[2] / cell]));
  }

  /** The same seen from below. */
  ceiling(x: P2, z: P2, y: number, paint: Paint): void {
    const [[x0, x1], [z0, z1]] = [x, z];
    this.poly([[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]], [0, -1, 0], paint, [[0, 0], [x1 - x0, 0], [x1 - x0, z1 - z0], [0, z1 - z0]]);
  }

  /** A clump of leaves: crossed, bent sheets that the material cuts into leaves. The drone passes them. */
  tuft(at: P3, r: number, tall: number, color: Color, seed: number, sheets = 3): void {
    const [x, y, z] = at;
    this.soft(() => {
      for (let k = 0; k < sheets; k++) {
        const a = seed * 6 + (k * Math.PI) / sheets;
        const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
        this.poly(
          [[x - c, y, z - s], [x + c, y, z + s], [x + c * 1.2, y + tall, z + s * 1.2], [x - c * 1.2, y + tall, z - s * 1.2]],
          unit([-Math.sin(a), 0.5, Math.cos(a)]),
          { part: PART.leaves, color, seed: (seed + k * 0.17) % 1, wide: Math.round(r * 100) },
          [[0, 0], [1, 0], [1, 1], [0, 1]],
        );
      }
    });
  }

  get triangles(): number {
    return (this.corners + this.threads.length) / 3;
  }

  /** Triangles of the shape that stops the drone. */
  get stops(): number {
    return this.solid / 9;
  }

  /** All that is drawn, cut to its size. */
  get drawn(): Drawn {
    const v = this.vertices;
    const index = new Uint32Array(this.corners + this.threads.length);
    index.set(this.index.subarray(0, this.corners));
    index.set(this.threads, this.corners);
    return {
      position: this.position.slice(0, v * 3),
      normal: this.normal.slice(0, v * 4),
      tone: this.tone.slice(0, v * 4),
      cell: this.cell.slice(0, v * 2),
      info: this.info.slice(0, v * 4),
      index,
    };
  }

  /** The corners of the triangles that stop the drone. */
  get solids(): Float32Array<ArrayBuffer> {
    return this.hull.slice(0, this.solid);
  }
}

const NO_CELL: P2 = [0, 0];
const NOTHING: Paint = { part: PART.plain, color: new Color(0) };

/** Which way a wall looks: away from the balcony, to the visitor's left, toward the balcony, to the visitor's right. */
export type Turn = "front" | "left" | "back" | "right";

/** An opening in a wall. An arch rises `rise` over `y1` in the middle, in `steps` pieces; 0 is a straight head. */
export type Hole = { u0: number; u1: number; y0: number; y1: number; rise: number; steps?: number };

/** The line of an arch from its left foot to its right one, as (u, y). */
export function arcOf({ u0, u1, y1, rise, steps = 10 }: Hole, grow = 0): P2[] {
  if (rise <= 0) return [[u0 - grow, y1 + grow], [u1 + grow, y1 + grow]];
  const half = (u1 - u0) / 2;
  const middle = (u0 + u1) / 2;
  const r = (half * half + rise * rise) / (2 * rise);
  const turn = rise >= half ? Math.PI / 2 : Math.asin(Math.min(1, half / r));
  const cy = y1 + rise - r;
  return Array.from({ length: steps + 1 }, (_, i) => {
    const a = -turn + (2 * turn * i) / steps;
    return [middle + Math.sin(a) * (r + grow), cy + Math.cos(a) * (r + grow)];
  });
}

/**
 * An upright wall plane that one draws on in metres: `u` runs to the right as one looks at it, `y` is up and `out`
 * counts from the plane toward the viewer. `u` is the world's own coordinate, with its sign, so walls line up.
 */
export class Face {
  private readonly w: CourtWriter;
  private readonly turn: Turn;
  private readonly plane: number;

  constructor(w: CourtWriter, turn: Turn, plane: number) {
    this.w = w;
    this.turn = turn;
    this.plane = plane;
  }

  at(u: number, y: number, out = 0): P3 {
    if (this.turn === "front") return [u, y, this.plane + out];
    if (this.turn === "back") return [-u, y, this.plane - out];
    return this.turn === "left" ? [this.plane + out, y, -u] : [this.plane - out, y, u];
  }

  /** A direction given along the wall, up and out of it. */
  dir(u: number, y: number, out: number): P3 {
    if (this.turn === "front") return [u, y, out];
    if (this.turn === "back") return [-u, y, -out];
    return this.turn === "left" ? [out, y, -u] : [-out, y, u];
  }

  /** The other side of a wall `thick` metres deep: `u` changes its sign there. */
  behind(thick: number): Face {
    const { turn, plane, w } = this;
    if (turn === "front") return new Face(w, "back", plane - thick);
    if (turn === "back") return new Face(w, "front", plane + thick);
    return turn === "left" ? new Face(w, "right", plane - thick) : new Face(w, "left", plane + thick);
  }

  rect(u0: number, u1: number, y0: number, y1: number, out: number, paint: Paint, cells?: readonly P2[]): void {
    if (u1 - u0 < 0.002 || y1 - y0 < 0.002) return;
    this.w.poly([this.at(u0, y0, out), this.at(u1, y0, out), this.at(u1, y1, out), this.at(u0, y1, out)], this.dir(0, 0, 1), paint, cells ?? [[u0, y0], [u1, y0], [u1, y1], [u0, y1]]);
  }

  /** Painted tiles of 0.15 m, counted from the left lower corner. They lie flat on the wall. */
  tiles(u0: number, u1: number, y0: number, y1: number, out: number, paint: Paint, size = 0.15): void {
    const [w, h] = [Math.max(1, Math.round((u1 - u0) / size)), Math.max(1, Math.round((y1 - y0) / size))];
    this.w.soft(() => this.box(u0, u1, y0, y1, out - 0.02, out, paint, "b", [[0, 0], [w, 0], [w, h], [0, h]]));
  }

  /** `skip` leaves sides out: f, b, l, r, t, u for front, back, left, right, top and under. */
  box(u0: number, u1: number, y0: number, y1: number, from: number, to: number, paint: Paint, skip = "b", cells?: readonly P2[]): void {
    const { w } = this;
    const a = (u: number, y: number, o: number): P3 => this.at(u, y, o);
    const has = (side: string): boolean => !skip.includes(side);
    const flat = (across: number, up: number): P2[] => [[0, 0], [across, 0], [across, up], [0, up]];
    const [wide, high, deep] = [u1 - u0, y1 - y0, to - from];
    if (has("f")) w.poly([a(u0, y0, to), a(u1, y0, to), a(u1, y1, to), a(u0, y1, to)], this.dir(0, 0, 1), paint, cells ?? flat(wide, high));
    if (has("b")) w.poly([a(u1, y0, from), a(u0, y0, from), a(u0, y1, from), a(u1, y1, from)], this.dir(0, 0, -1), paint, flat(wide, high));
    if (has("l")) w.poly([a(u0, y0, from), a(u0, y0, to), a(u0, y1, to), a(u0, y1, from)], this.dir(-1, 0, 0), paint, flat(deep, high));
    if (has("r")) w.poly([a(u1, y0, to), a(u1, y0, from), a(u1, y1, from), a(u1, y1, to)], this.dir(1, 0, 0), paint, flat(deep, high));
    if (has("t")) w.poly([a(u0, y1, to), a(u1, y1, to), a(u1, y1, from), a(u0, y1, from)], this.dir(0, 1, 0), paint, flat(wide, deep));
    if (has("u")) w.poly([a(u0, y0, from), a(u1, y0, from), a(u1, y0, to), a(u0, y0, to)], this.dir(0, -1, 0), paint, flat(wide, deep));
  }

  /** The same outline (out, y) all along the wall, as a moulding or a carved bracket. It runs from below round the front. */
  prism(outline: readonly P2[], u0: number, u1: number, paint: Paint, ends = true, smooth = 0.86): void {
    const { w } = this;
    const flat = outline.slice(1).map(([o1, y1], i): P2 => {
      const [o0, y0] = outline[i];
      const l = Math.hypot(o1 - o0, y1 - y0) || 1;
      return [(y1 - y0) / l, -(o1 - o0) / l];
    });
    const soft = (i: number, k: number): P2 => {
      const [a, b] = [flat[i], flat[k] ?? flat[i]];
      if (a[0] * b[0] + a[1] * b[1] < smooth) return a;
      const l = Math.hypot(a[0] + b[0], a[1] + b[1]) || 1;
      return [(a[0] + b[0]) / l, (a[1] + b[1]) / l];
    };
    let run = 0;
    flat.forEach((_, i) => {
      const [[o0, y0], [o1, y1]] = [outline[i], outline[i + 1]];
      const [m, n] = [soft(i, i - 1), soft(i, i + 1)];
      const [low, high] = [this.dir(0, m[1], m[0]), this.dir(0, n[1], n[0])];
      const next = run + Math.hypot(o1 - o0, y1 - y0);
      w.poly([this.at(u0, y0, o0), this.at(u1, y0, o0), this.at(u1, y1, o1), this.at(u0, y1, o1)], [low, low, high, high], paint, [[0, run], [u1 - u0, run], [u1 - u0, next], [0, next]]);
      run = next;
    });
    if (!ends) return;
    // From its last corner, high at the wall, one sees every other corner of a carved bracket too.
    const line: P2[] = [outline[outline.length - 1], ...outline.slice(0, -1)];
    for (const [u, sign] of [[u0, -1], [u1, 1]] as const) w.poly(line.map(([o, y]) => this.at(u, y, o)), this.dir(sign, 0, 0), paint, line);
  }

  /** A stretch of wall with its openings side by side. */
  wall(u0: number, u1: number, y0: number, y1: number, holes: readonly Hole[], paint: Paint, out = 0): void {
    let at = u0;
    for (const hole of [...holes].sort((a, b) => a.u0 - b.u0)) {
      this.rect(at, hole.u0, y0, y1, out, paint);
      this.rect(hole.u0, hole.u1, y0, hole.y0, out, paint);
      const arc = arcOf(hole);
      for (let i = 1; i < arc.length; i++) {
        const [[a, ya], [b, yb]] = [arc[i - 1], arc[i]];
        this.w.poly([this.at(a, ya, out), this.at(b, yb, out), this.at(b, y1, out), this.at(a, y1, out)], this.dir(0, 0, 1), paint);
      }
      at = hole.u1;
    }
    this.rect(at, u1, y0, y1, out, paint);
  }

  /** The thickness of the wall inside an opening. */
  reveal(hole: Hole, deep: number, paint: Paint, out = 0, sill = true): void {
    const { w } = this;
    const { u0, u1, y0, y1 } = hole;
    const back = out - deep;
    if (y1 - y0 > 0.002) {
      w.poly([this.at(u0, y0, back), this.at(u0, y0, out), this.at(u0, y1, out), this.at(u0, y1, back)], this.dir(1, 0, 0), paint);
      w.poly([this.at(u1, y0, out), this.at(u1, y0, back), this.at(u1, y1, back), this.at(u1, y1, out)], this.dir(-1, 0, 0), paint);
    }
    if (sill) w.poly([this.at(u0, y0, out), this.at(u1, y0, out), this.at(u1, y0, back), this.at(u0, y0, back)], this.dir(0, 1, 0), paint);
    const arc = arcOf(hole);
    const middle = (u0 + u1) / 2;
    const n = ([u, y]: P2): P3 => (hole.rise > 0 ? this.dir(...(unit([middle - u, y1 - y - (u1 - u0) * 0.25, 0]) as P3)) : this.dir(0, -1, 0));
    for (let i = 1; i < arc.length; i++) {
      const [a, b] = [arc[i - 1], arc[i]];
      w.poly([this.at(a[0], a[1], out), this.at(b[0], b[1], out), this.at(b[0], b[1], back), this.at(a[0], a[1], back)], [n(a), n(b), n(b), n(a)], paint);
    }
  }

  /** A flat sheet that fills an opening. */
  fill(hole: Hole, out: number, paint: Paint, cellOf?: (u: number, y: number) => P2): void {
    const line: P2[] = [[hole.u0, hole.y0], [hole.u1, hole.y0], ...arcOf(hole).reverse()];
    this.w.poly(
      line.map(([u, y]) => this.at(u, y, out)),
      this.dir(0, 0, 1),
      paint,
      cellOf ? line.map(([u, y]) => cellOf(u, y)) : line,
    );
  }

  /** A band that follows the head of an opening, or the whole of it with its two sides. `cell` is the size of a tile in it. */
  band(hole: Hole, wide: number, from: number, to: number, paint: Paint, sides = false, cell = 0.15): void {
    const { w } = this;
    const [inner, outer] = [arcOf(hole), arcOf(hole, wide)];
    if (sides) {
      inner.unshift([hole.u0, hole.y0]);
      inner.push([hole.u1, hole.y0]);
      outer.unshift([hole.u0 - wide, hole.y0]);
      outer.push([hole.u1 + wide, hole.y0]);
    }
    let run = 0;
    w.soft(() => {
      for (let i = 1; i < inner.length; i++) {
        const [a, b, c, d] = [inner[i - 1], inner[i], outer[i], outer[i - 1]];
        const l = Math.hypot(c[0] - d[0], c[1] - d[1]) || 1;
        const long = l / cell;
        const v = Math.max(1, Math.round(wide / cell));
        w.poly([this.at(a[0], a[1], to), this.at(b[0], b[1], to), this.at(c[0], c[1], to), this.at(d[0], d[1], to)], this.dir(0, 0, 1), paint, [[run, 0], [run + long, 0], [run + long, v], [run, v]]);
        const n: P2 = [-(c[1] - d[1]) / l, (c[0] - d[0]) / l];
        w.poly([this.at(d[0], d[1], to), this.at(c[0], c[1], to), this.at(c[0], c[1], from), this.at(d[0], d[1], from)], this.dir(n[0], n[1], 0), paint, [[run, 0.9], [run + long, 0.9], [run + long, 1], [run, 1]]);
        run += long;
      }
    });
  }
}

/** Places on a line, for things that repeat. */
export const spread = (from: number, to: number, gap: number): number[] => {
  const count = Math.max(1, Math.round((to - from) / gap));
  return Array.from({ length: count + 1 }, (_, i) => from + ((to - from) * i) / count);
};
