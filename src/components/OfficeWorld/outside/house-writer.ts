import { BufferAttribute, BufferGeometry, Color } from "three";
import { random } from "./random.ts";

/**
 * What a face of our house is made of. house-material.ts reads it for each pixel. A line is something plain and thin: its
 * `cell` and `use` hold how far each corner is from its middle, x, y and z, or 0 along its length.
 */
export const PART = { stucco: 0, stone: 1, plain: 2, pane: 3, leaves: 4, lamp: 5, slats: 6, paving: 7, blade: 8, frond: 9, water: 10, line: 11 } as const;
export type Part = (typeof PART)[keyof typeof PART];

/** Steps in a seed: a varying is not the same number on every pixel of a face, so the shader rounds it. */
export const SEEDS = 1024;

/**
 * The lamp that lights a face at night. A point lamp has its place and its power in watts. A row of lamps in the
 * ground that graze a wall has the place of one along the wall, their height, the metres from one to the next, and,
 * below zero, the height over which their light falls to a third.
 */
export type Lamp = readonly [x: number, y: number, z: number, power: number];
export const NO_LAMP: Lamp = [0, 0, 0, 0];
export const graze = (along: number, y: number, gap: number, tall: number): Lamp => [along, y, gap, -tall];

export type Solid = { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number };
export type Sides = { front?: boolean; back?: boolean; left?: boolean; right?: boolean; top?: boolean; under?: boolean };
export const ALL: Sides = { front: true, back: true, left: true, right: true, top: true, under: true };

export type Look = {
  part: Part;
  color: Color;
  /** Different for each room and plant, 0 to 1. */
  seed?: number;
  /** A pane: 0 nobody in, 1 a lit room, 2 lit behind curtains, 3 a screen's light. Slats: 0 upright, 1 lying, 2 under a ceiling. Paving: 0 slabs, 1 gravel. */
  use?: number;
  lamp?: Lamp;
  /** Light from the rooms behind it at night, 0 to 1. */
  glow?: number;
};

/** The size of the room behind a pane, metres: half its width, its height, and how deep it is. */
export type Room = { half: number; tall: number; deep: number };
/** A byte of the pane's colour stands for this share of a metre. */
export const ROOM_BYTE = 1 / 25;

/** Leaves give way to the drone. */
const SOFT: readonly number[] = [PART.leaves, PART.frond, PART.blade];
/** Faces that the writer has room for at first: a little more than the house has. */
const ROOM_FOR = 106_000;
/** A box thinner than this in two directions is a line: the page never draws it thinner than a pixel, see house-material.ts. */
const THIN = 0.07;

/** Gathers the house into one geometry, and remembers its solid boxes for the shadows. */
export class HouseWriter {
  readonly solids: Solid[] = [];
  readonly rnd: () => number;
  private faces = 0;
  private position: Float32Array;
  private normal: Int8Array;
  private tone: Uint8Array;
  private cell: Float32Array;
  private info: Float32Array;
  private lamps: Float32Array;
  private index: Uint32Array;
  /** The corners of the faces that stop the drone, three for each triangle. */
  private readonly hard: number[] = [];

  constructor(room = ROOM_FOR, seed = 118) {
    this.rnd = random(seed);
    this.position = new Float32Array(room * 12);
    this.normal = new Int8Array(room * 16);
    this.tone = new Uint8Array(room * 16);
    this.cell = new Float32Array(room * 8);
    this.info = new Float32Array(room * 12);
    this.lamps = new Float32Array(room * 16);
    this.index = new Uint32Array(room * 6);
  }

  private grow(): void {
    const twice = <T extends Float32Array | Int8Array | Uint8Array | Uint32Array>(old: T): T => {
      const more = new (old.constructor as new (length: number) => T)(old.length * 2);
      more.set(old as never);
      return more;
    };
    this.position = twice(this.position);
    this.normal = twice(this.normal);
    this.tone = twice(this.tone);
    this.cell = twice(this.cell);
    this.info = twice(this.info);
    this.lamps = twice(this.lamps);
    this.index = twice(this.index);
  }

  /** Four corners, counter-clockwise from outside, with the normals of the four when they differ. */
  quad(corners: readonly number[], n: readonly number[], look: Look, cells: readonly number[] = [0, 0, 1, 0, 1, 1, 0, 1], room?: Room): void {
    const face = this.faces++;
    if (face * 6 === this.index.length) this.grow();
    const { position, normal, tone, cell, info, lamps, index } = this;
    const { part, color, seed = 0, use = 0, lamp = NO_LAMP, glow = 0 } = look;
    const red = room ? room.half / ROOM_BYTE : Math.sqrt(color.r) * 255;
    const green = room ? room.tall / ROOM_BYTE : Math.sqrt(color.g) * 255;
    const blue = room ? room.deep / ROOM_BYTE : Math.sqrt(color.b) * 255;
    const dice = Math.floor(seed * SEEDS) / SEEDS;
    const own = n.length === 12 ? 3 : 0;
    for (let k = 0; k < 12; k++) position[face * 12 + k] = corners[k];
    for (let k = 0; k < 8; k++) cell[face * 8 + k] = cells[k];
    for (let i = 0; i < 4; i++) {
      const three = face * 12 + i * 3;
      const four = face * 16 + i * 4;
      for (let k = 0; k < 3; k++) normal[four + k] = n[i * own + k] * 127;
      tone[four] = red;
      tone[four + 1] = green;
      tone[four + 2] = blue;
      tone[four + 3] = glow * 255;
      info[three] = part;
      info[three + 1] = dice;
      info[three + 2] = use;
      for (let k = 0; k < 4; k++) lamps[four + k] = lamp[k];
    }
    // The page turns the normal of a face it sees from behind, so each face must wind the way its normal points.
    const ax = corners[6] - corners[0];
    const ay = corners[7] - corners[1];
    const az = corners[8] - corners[2];
    const bx = corners[9] - corners[3];
    const by = corners[10] - corners[4];
    const bz = corners[11] - corners[5];
    const faces = (ay * bz - az * by) * n[0] + (az * bx - ax * bz) * n[1] + (ax * by - ay * bx) * n[2] >= 0;
    const first = face * 4;
    const at = face * 6;
    index[at] = index[at + 3] = first;
    index[at + 1] = first + (faces ? 1 : 2);
    index[at + 2] = first + (faces ? 2 : 1);
    index[at + 4] = first + (faces ? 2 : 3);
    index[at + 5] = first + (faces ? 3 : 2);
    if (!SOFT.includes(part)) this.hard.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }

  /** Copies what another writer holds: scaled, turned around its foot, and lit by its own lamp. It must be soft, like a plant. */
  stamp(model: HouseWriter, x: number, y: number, z: number, wide: number, high: number, turn: number, lamp: Lamp): void {
    const first = this.faces * 4;
    const count = model.faces * 4;
    this.faces += model.faces;
    while (this.faces * 6 > this.index.length) this.grow();
    const { position, normal, lamps, index } = this;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    this.tone.set(model.tone.subarray(0, count * 4), first * 4);
    this.cell.set(model.cell.subarray(0, count * 2), first * 2);
    this.info.set(model.info.subarray(0, count * 3), first * 3);
    for (let v = 0; v < count; v++) {
      const px = model.position[v * 3];
      const pz = model.position[v * 3 + 2];
      const nx = model.normal[v * 4];
      const nz = model.normal[v * 4 + 2];
      const three = (first + v) * 3;
      const four = (first + v) * 4;
      position[three] = x + (px * c - pz * s) * wide;
      position[three + 1] = y + model.position[v * 3 + 1] * high;
      position[three + 2] = z + (px * s + pz * c) * wide;
      // A turned normal must not pass the end of its byte.
      normal[four] = Math.max(-127, Math.min(127, nx * c - nz * s));
      normal[four + 1] = model.normal[v * 4 + 1];
      normal[four + 2] = Math.max(-127, Math.min(127, nx * s + nz * c));
      lamps[four] = lamp[0];
      lamps[four + 1] = lamp[1];
      lamps[four + 2] = lamp[2];
      lamps[four + 3] = lamp[3];
    }
    const at = (first / 4) * 6;
    for (let i = 0; i < model.faces * 6; i++) index[at + i] = first + model.index[i];
  }

  /** An upright box. `casts` false leaves it out of the shadows, for what is thinner than they can show. */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, look: Look, sides: Sides = ALL, casts = true): void {
    const first = this.faces;
    if (sides.front) this.quad([x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1], [0, 0, 1], look);
    if (sides.back) this.quad([x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0], [0, 0, -1], look);
    if (sides.left) this.quad([x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0], [-1, 0, 0], look);
    if (sides.right) this.quad([x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1], [1, 0, 0], look);
    if (sides.top) this.quad([x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0], [0, 1, 0], look);
    if (sides.under) this.quad([x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1], [0, -1, 0], look);
    if (casts && Math.min(x1 - x0, y1 - y0, z1 - z0) > 0.018) this.shade(x0, x1, y0, y1, z0, z1);
    const size = [x1 - x0, y1 - y0, z1 - z0];
    if (look.part !== PART.plain || size.filter((v) => v < THIN).length < 2) return;
    const middle = [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2];
    for (let v = first * 4; v < this.faces * 4; v++) {
      const [x, y, z] = [0, 1, 2].map((k) => (size[k] < THIN ? this.position[v * 3 + k] - middle[k] : 0));
      this.info[v * 3] = PART.line;
      this.cell[v * 2] = x;
      this.cell[v * 2 + 1] = y;
      this.info[v * 3 + 2] = z;
    }
  }

  /** Something that throws a shadow and is drawn elsewhere, or not as a box. */
  shade(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    this.solids.push({ x0, x1, y0, y1, z0, z1 });
  }

  /** A round post or trunk with smooth sides. */
  drum(x: number, z: number, y0: number, y1: number, r0: number, r1: number, sides: number, look: Look, lid = false): void {
    for (let i = 0; i < sides; i++) {
      const [a, b] = [(i / sides) * Math.PI * 2, ((i + 1) / sides) * Math.PI * 2];
      const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
      this.quad(
        [x + cb * r0, y0, z + sb * r0, x + ca * r0, y0, z + sa * r0, x + ca * r1, y1, z + sa * r1, x + cb * r1, y1, z + sb * r1],
        [cb, 0, sb, ca, 0, sa, ca, 0, sa, cb, 0, sb],
        look,
        [i + 1, y0, i, y0, i, y1, i + 1, y1],
      );
      if (lid && i % 2 === 0 && i + 2 <= sides) {
        const c = ((i + 2) / sides) * Math.PI * 2;
        this.quad([x, y1, z, x + Math.cos(c) * r1, y1, z + Math.sin(c) * r1, x + cb * r1, y1, z + sb * r1, x + ca * r1, y1, z + sa * r1], [0, 1, 0], look);
      }
    }
    const r = Math.max(r0, r1) * 0.86;
    if (r > 0.02) this.shade(x - r, x + r, y0, y1, z - r, z + r);
  }

  get triangles(): number {
    return this.faces * 2;
  }

  geometry(): BufferGeometry {
    const { faces } = this;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.position.slice(0, faces * 12), 3));
    g.setAttribute("normal", new BufferAttribute(this.normal.slice(0, faces * 16), 4, true));
    g.setAttribute("tone", new BufferAttribute(this.tone.slice(0, faces * 16), 4, true));
    g.setAttribute("cell", new BufferAttribute(this.cell.slice(0, faces * 8), 2));
    g.setAttribute("info", new BufferAttribute(this.info.slice(0, faces * 12), 3));
    g.setAttribute("lamp", new BufferAttribute(this.lamps.slice(0, faces * 16), 4));
    g.setIndex(new BufferAttribute(this.index.slice(0, faces * 6), 1));
    return g;
  }

  /** Only the corners of what is hard, for a Collider. */
  hardFaces(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.position.slice(0, this.faces * 12), 3));
    g.setIndex(this.hard);
    return g;
  }
}

/**
 * An upright side of a volume. `u` runs to the right for someone who stands before it, `y` up, and `out` toward
 * that person, so that one piece of code makes a window on any side.
 */
export class Side {
  private readonly w: HouseWriter;
  private readonly x: number;
  private readonly z: number;
  private readonly nx: number;
  private readonly nz: number;
  private readonly tx: number;
  private readonly tz: number;

  constructor(w: HouseWriter, x: number, z: number, nx: number, nz: number) {
    this.w = w;
    this.x = x;
    this.z = z;
    this.nx = nx;
    this.nz = nz;
    this.tx = nz;
    this.tz = -nx;
  }

  at(u: number, y: number, out: number): [number, number, number] {
    return [this.x + this.tx * u + this.nx * out, y, this.z + this.tz * u + this.nz * out];
  }

  /** A box by its bounds on this side. Its back is left out, and with `stands` its foot as well. */
  box(u0: number, u1: number, y0: number, y1: number, o0: number, o1: number, look: Look, casts = true, back = false, stands = false): void {
    const [ax, , az] = this.at(u0, 0, o0);
    const [bx, , bz] = this.at(u1, 0, o1);
    const sides: Sides = back
      ? { ...ALL, under: !stands }
      : { front: this.nz >= 0, back: this.nz <= 0, left: this.nx <= 0, right: this.nx >= 0, top: true, under: !stands };
    this.w.box(Math.min(ax, bx), Math.max(ax, bx), y0, y1, Math.min(az, bz), Math.max(az, bz), look, sides, casts);
  }

  /** A flat piece that faces the viewer. */
  face(u0: number, u1: number, y0: number, y1: number, out: number, look: Look, cells?: readonly number[], room?: Room): void {
    if (u1 - u0 < 0.001 || y1 - y0 < 0.001) return;
    const p = [this.at(u0, y0, out), this.at(u1, y0, out), this.at(u1, y1, out), this.at(u0, y1, out)].flat();
    this.w.quad(p, [this.nx, 0, this.nz], look, cells, room);
  }

  /** Something solid behind the wall that only its shadow tells of. */
  shade(u0: number, u1: number, y0: number, y1: number, o0: number, o1: number): void {
    const [a, , b] = this.at(u0, 0, o0);
    const [c, , d] = this.at(u1, 0, o1);
    this.w.shade(Math.min(a, c), Math.max(a, c), y0, y1, Math.min(b, d), Math.max(b, d));
  }

  /** The wall, `thick` metres for the shadows, with its holes left out, each hole as [u0, u1, y0, y1]. */
  wall(u0: number, u1: number, y0: number, y1: number, holes: readonly (readonly [number, number, number, number])[], look: Look, thick: number): void {
    const cuts = [...new Set([y0, y1, ...holes.flatMap((h) => [h[2], h[3]])])].filter((y) => y >= y0 && y <= y1).sort((a, b) => a - b);
    cuts.slice(1).forEach((top, i) => {
      const low = cuts[i];
      let at = u0;
      const here = holes.filter((h) => h[2] < top - 1e-4 && h[3] > low + 1e-4).sort((a, b) => a[0] - b[0]);
      const piece = (a: number, b: number): void => {
        if (b - a < 0.001) return;
        this.face(a, b, low, top, 0, look);
        this.shade(a, b, low, top, -thick, 0);
      };
      for (const [a, b] of here) {
        piece(at, a);
        at = Math.max(at, b);
      }
      piece(at, u1);
    });
  }

  /** The four inner sides of a hole that goes `deep` into the wall. */
  reveal(u0: number, u1: number, y0: number, y1: number, deep: number, look: Look, floor = look, ceiling = look): void {
    const q = (a: number[], b: number[], c: number[], d: number[], n: readonly number[], l: Look): void => this.w.quad([...a, ...b, ...c, ...d], n, l);
    const t = [this.tx, 0, this.tz];
    q(this.at(u0, y0, -deep), this.at(u0, y0, 0), this.at(u0, y1, 0), this.at(u0, y1, -deep), t, look);
    q(this.at(u1, y0, 0), this.at(u1, y0, -deep), this.at(u1, y1, -deep), this.at(u1, y1, 0), t.map((v) => -v), look);
    q(this.at(u0, y0, 0), this.at(u1, y0, 0), this.at(u1, y0, -deep), this.at(u0, y0, -deep), [0, 1, 0], floor);
    q(this.at(u0, y1, -deep), this.at(u1, y1, -deep), this.at(u1, y1, 0), this.at(u0, y1, 0), [0, -1, 0], ceiling);
  }
}
