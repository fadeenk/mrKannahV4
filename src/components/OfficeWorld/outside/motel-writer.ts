import { BufferAttribute, BufferGeometry, Color } from "three";
import { groupByKind } from "./by-kind.ts";
import { STREET_Y } from "./layout.ts";
import { grown } from "./quarter-writer.ts";
import { random } from "./random.ts";

/** What a face of the motel is made of. motel-material.ts draws each. */
export const PART = {
  plain: 0,
  brick: 1,
  ledge: 2,
  breeze: 3,
  mosaic: 4,
  pane: 5,
  lamp: 6,
  ground: 7,
  door: 9,
  terrazzo: 10,
  roof: 11,
  grille: 12,
  label: 13,
  lobby: 14,
} as const;
export type Part = (typeof PART)[keyof typeof PART];
/** The parts of each draw of the motel. */
export const MOTEL_DRAWS: readonly (readonly Part[])[] = [
  [PART.plain, PART.brick, PART.ledge, PART.terrazzo, PART.roof, PART.grille, PART.label, PART.mosaic, PART.lamp, PART.door],
  [PART.pane, PART.lobby],
  [PART.ground],
  [PART.breeze],
];

/** What burns: `use` of a lamp. */
export const GLOW = { globe: 0, teal: 1, coral: 2, sun: 3, white: 4 } as const;

export type Paint = {
  readonly part: Part;
  /** Square roots of the colour, and how much it shines, as bytes. */
  readonly tone: readonly [number, number, number, number];
  /** 0 to 1, different for each thing of a kind. */
  readonly seed?: number;
  /** Whole numbers up to 255, whose meaning depends on the part. */
  readonly use?: number;
  readonly code?: number;
};
const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));
export function paint(hex: string, gloss = 0.2, part: Part = PART.plain, more: Partial<Pick<Paint, "seed" | "use" | "code">> = {}): Paint {
  const { r, g, b } = new Color(hex);
  return { part, tone: [byte(Math.sqrt(r)), byte(Math.sqrt(g)), byte(Math.sqrt(b)), byte(gloss)], ...more };
}

export type P3 = readonly [number, number, number];
type Cover = readonly [y: number, edge: number];
type Lamp = readonly [x: number, y: number, z: number, watts: number];

/** What the 16-bit numbers of a place and of a lamp stand for. */
export const UNIT = { metres: 64, watts: 256 } as const;
/** Height of a roof over a face that has none. */
export const OPEN = 63;
const METRE = 32767 / UNIT.metres;
const WATT = 32767 / UNIT.watts;
const WHOLE = [0, 0, 1, 0, 1, 1, 0, 1] as const;

/** Width and height of one breeze block. Nine fill a floor between its slabs. */
export const BLOCK = 0.29333;

const START = { corners: 120_000, triangles: 60_000, solid: 9_000 } as const;

/**
 * Gathers the shapes of the motel into one geometry, and simple walls for the drone into another. A place is told as
 * (u, y, out): along a front, up, and out of it. `at` sets the front down in the world, so that one piece of code draws
 * fronts on every side.
 */
export class MotelWriter {
  readonly rnd = random(118);
  private position = new Float32Array(START.corners * 3);
  private normal = new Int8Array(START.corners * 4);
  private tone = new Uint8Array(START.corners * 4);
  private info = new Uint8Array(START.corners * 4);
  private cell = new Float32Array(START.corners * 2);
  private room = new Int16Array(START.corners * 4);
  private light = new Int16Array(START.corners * 4);
  private index = new Uint32Array(START.triangles * 3);
  private walls = new Float32Array(START.solid * 9);
  private corners = 0;
  private indices = 0;
  private walled = 0;
  private x = 0;
  private y = 0;
  private z = 0;
  private cos = 1;
  private sin = 0;
  private cover: Cover = [STREET_Y + OPEN, 0];
  private floor: number = STREET_Y;
  private lamp: Lamp = [0, STREET_Y, 0, 0];

  /** Draws with its origin at a place of the present frame, turned by quarter turns: 1 looks along +X, 2 along -Z. */
  at(x: number, y: number, z: number, turn: number, draw: () => void): void {
    const { x: x0, y: y0, z: z0, cos, sin } = this;
    this.x = x0 + x * cos + z * sin;
    this.y = y0 + y;
    this.z = z0 - x * sin + z * cos;
    const a = (turn * Math.PI) / 2;
    const whole = Number.isInteger(turn);
    const c = whole ? Math.round(Math.cos(a)) : Math.cos(a);
    const s = whole ? Math.round(Math.sin(a)) : Math.sin(a);
    this.cos = cos * c - sin * s;
    this.sin = sin * c + cos * s;
    draw();
    this.x = x0;
    this.y = y0;
    this.z = z0;
    this.cos = cos;
    this.sin = sin;
  }

  /** Draws under a roof: `y` is its underside, `edge` how far out it reaches. */
  under(y: number, edge: number, draw: () => void): void {
    const before = this.cover;
    this.cover = [y + this.y, edge];
    draw();
    this.cover = before;
  }

  /** Draws on a floor at `y`: what meets it gets dark there. */
  on(y: number, draw: () => void): void {
    const before = this.floor;
    this.floor = y + this.y;
    draw();
    this.floor = before;
  }

  /** Draws in the light of one lamp. */
  lit(x: number, y: number, z: number, watts: number, draw: () => void): void {
    const before = this.lamp;
    this.lamp = [this.x + x * this.cos + z * this.sin, this.y + y, this.z - x * this.sin + z * this.cos, watts];
    draw();
    this.lamp = before;
  }

  /**
   * Four corners, counter-clockwise from outside, with one normal or four. `cells` are the coordinates of the picture:
   * 0 to 1 over a pane, blocks over breeze, metres over the rest. `size` tells a pane its metres.
   */
  quad(corners: readonly number[], n: readonly number[], of: Paint, cells: readonly number[] = WHOLE, size: readonly [number, number] | null = null): void {
    const first = this.corners;
    this.need(4, 6);
    const many = n.length > 3 ? 3 : 0;
    for (let i = 0; i < 4; i++) {
      const [c, k] = [i * 3, i * many];
      this.corner(corners[c], corners[c + 1], corners[c + 2], n[k], n[k + 1], n[k + 2], cells[i * 2], cells[i * 2 + 1], of, size);
    }
    this.join(first, first + 1, first + 2, first + 3);
  }

  /** Writes one corner. This runs a hundred thousand times while the page waits, so it takes no list apart. */
  private corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, u: number, v: number, of: Paint, size: readonly [number, number] | null): void {
    const { cos, sin, cover, lamp, position, normal, tone, info, cell, room, light } = this;
    const at = this.corners++;
    const p = at * 3;
    const o = at * 4;
    position[p] = this.x + x * cos + z * sin;
    position[p + 1] = this.y + y;
    position[p + 2] = this.z - x * sin + z * cos;
    const long = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    normal[o] = (nx * cos + nz * sin) * long;
    normal[o + 1] = ny * long;
    normal[o + 2] = (nz * cos - nx * sin) * long;
    const color = of.tone;
    tone[o] = color[0];
    tone[o + 1] = color[1];
    tone[o + 2] = color[2];
    tone[o + 3] = color[3];
    info[o] = of.part;
    info[o + 1] = byte(of.seed ?? 0);
    info[o + 2] = of.use ?? 0;
    info[o + 3] = of.code ?? 0;
    cell[at * 2] = u;
    cell[at * 2 + 1] = v;
    room[o] = size ? size[0] * METRE : (cover[0] - STREET_Y) * METRE;
    room[o + 1] = size ? size[1] * METRE : (cover[1] - z) * METRE;
    room[o + 2] = (this.floor - STREET_Y) * METRE;
    light[o] = lamp[0] * METRE;
    light[o + 1] = (lamp[1] - STREET_Y) * METRE;
    light[o + 2] = lamp[2] * METRE;
    light[o + 3] = lamp[3] * WATT;
  }

  /** Two triangles between four corners. */
  private join(a: number, b: number, c: number, d: number): void {
    this.triangle(a, b, c);
    this.triangle(a, c, d);
  }

  private triangle(a: number, b: number, c: number): void {
    const { index } = this;
    const t = this.indices;
    index[t] = a;
    index[t + 1] = b;
    index[t + 2] = c;
    this.indices = t + 3;
  }

  /** Makes room for so many more corners and entries of the index. */
  private need(corners: number, indices: number): void {
    if (this.indices + indices > this.index.length) this.index = grown(this.index, this.indices + indices);
    const all = this.corners + corners;
    if (all * 4 <= this.tone.length) return;
    this.position = grown(this.position, all * 3);
    this.normal = grown(this.normal, all * 4);
    this.tone = grown(this.tone, all * 4);
    this.info = grown(this.info, all * 4);
    this.cell = grown(this.cell, all * 2);
    this.room = grown(this.room, all * 4);
    this.light = grown(this.light, all * 4);
  }

  /** Four corners whose normal follows from them. Its picture runs in metres along its first edge. */
  face(a: P3, b: P3, c: P3, d: P3, of: Paint, cells?: readonly number[]): void {
    const [ux, uy, uz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const [vx, vy, vz] = [d[0] - b[0], d[1] - b[1], d[2] - b[2]];
    const wide = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const high = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    this.quad([...a, ...b, ...c, ...d], [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx], of, cells ?? [0, 0, wide, 0, wide, high, 0, high]);
  }

  /** A box. `sides` names its faces: f(ront) b(ack) l(eft) r(ight) t(op) u(nder). */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, of: Paint, sides = "flrtu", lid: Paint = of, below: Paint = of): void {
    const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
    if (sides.includes("f")) this.quad([x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1], [0, 0, 1], of, [0, 0, w, 0, w, h, 0, h]);
    if (sides.includes("b")) this.quad([x1, y0, z0, x0, y0, z0, x0, y1, z0, x1, y1, z0], [0, 0, -1], of, [0, 0, w, 0, w, h, 0, h]);
    if (sides.includes("l")) this.quad([x0, y0, z0, x0, y0, z1, x0, y1, z1, x0, y1, z0], [-1, 0, 0], of, [0, 0, d, 0, d, h, 0, h]);
    if (sides.includes("r")) this.quad([x1, y0, z1, x1, y0, z0, x1, y1, z0, x1, y1, z1], [1, 0, 0], of, [0, 0, d, 0, d, h, 0, h]);
    if (sides.includes("t")) this.quad([x0, y1, z1, x1, y1, z1, x1, y1, z0, x0, y1, z0], [0, 1, 0], lid, [0, 0, w, 0, w, d, 0, d]);
    if (sides.includes("u")) this.quad([x0, y0, z0, x1, y0, z0, x1, y0, z1, x0, y0, z1], [0, -1, 0], below, [0, 0, w, 0, w, d, 0, d]);
  }

  /** A box that also stops the drone. */
  block(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, of: Paint, sides?: string, lid?: Paint, below?: Paint): void {
    this.box(x0, x1, y0, y1, z0, z1, of, sides, lid, below);
    this.solid(x0, x1, y0, y1, z0, z1);
  }

  /** A box for the drone alone. */
  solid(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void {
    const p = (k: number): P3 => [k & 1 ? x1 : x0, k & 2 ? y1 : y0, k & 4 ? z1 : z0];
    for (const [a, b, c, d] of [[4, 5, 7, 6], [1, 0, 2, 3], [0, 4, 6, 2], [5, 1, 3, 7], [6, 7, 3, 2], [0, 1, 5, 4]]) this.sheet(p(a), p(b), p(c), p(d));
  }

  /** Four corners of a wall for the drone alone. */
  sheet(a: P3, b: P3, c: P3, d: P3): void {
    this.walls = grown(this.walls, this.walled + 18);
    for (const [x, y, z] of [a, b, c, a, c, d]) {
      this.walls[this.walled++] = this.x + x * this.cos + z * this.sin;
      this.walls[this.walled++] = this.y + y;
      this.walls[this.walled++] = this.z - x * this.sin + z * this.cos;
    }
  }

  /** A flat piece of front at `z`. */
  wall(x0: number, x1: number, y0: number, y1: number, z: number, of: Paint): void {
    if (x1 - x0 > 0.001 && y1 - y0 > 0.001) this.quad([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z], [0, 0, 1], of, [x0, y0, x1, y0, x1, y1, x0, y1]);
  }

  /** A front with holes that stand side by side, all from `sill` to `head`. */
  pierced(x0: number, x1: number, y0: number, y1: number, z: number, of: Paint, holes: readonly (readonly [number, number])[], sill: number, head: number): void {
    this.wall(x0, x1, y0, sill, z, of);
    this.wall(x0, x1, head, y1, z, of);
    let from = x0;
    for (const [a, b] of holes) {
      this.wall(from, a, sill, head, z, of);
      from = b;
    }
    this.wall(from, x1, sill, head, z, of);
  }

  /** A screen of breeze blocks whose blocks begin at its lower left corner. */
  breeze(x0: number, x1: number, y0: number, y1: number, z: number, of: Paint): void {
    const [w, h] = [(x1 - x0) / BLOCK, (y1 - y0) / BLOCK];
    this.quad([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z], [0, 0, 1], of, [0, 0, w, 0, w, h, 0, h]);
  }

  /** A thin plate between two level lines, as the fold of a roof: each line by its front and its back end. It stops the drone. */
  plate(a0: P3, a1: P3, b0: P3, b1: P3, thick: number, top: Paint, below: Paint, edge: Paint, ends = ""): void {
    const low = ([x, y, z]: P3): P3 => [x, y - thick, z];
    const [c0, c1, d0, d1] = [low(a0), low(a1), low(b0), low(b1)];
    this.face(a0, b0, b1, a1, top);
    this.face(d0, c0, c1, d1, below);
    this.face(c0, d0, b0, a0, edge);
    this.face(d1, c1, a1, b1, edge);
    for (const [name, corners] of [["a", [c1, c0, a0, a1]], ["b", [d0, d1, b1, b0]]] as const) {
      if (!ends.includes(name)) continue;
      this.face(corners[0], corners[1], corners[2], corners[3], edge);
      this.sheet(corners[0], corners[1], corners[2], corners[3]);
    }
    this.sheet(a0, b0, b1, a1);
    this.sheet(d0, c0, c1, d1);
    this.sheet(c0, d0, b0, a0);
    this.sheet(d1, c1, a1, b1);
  }

  /** A round bar along points, with an even or a changing radius. */
  tube(points: readonly P3[], r: number, sides: number, of: Paint, end = r): void {
    const count = points.length;
    const first = this.corners;
    this.need(count * sides, (count - 1) * sides * 6);
    let [sx, sy, sz] = [0, 0, 0];
    for (let i = 0; i < count; i++) {
      const a = points[Math.max(0, i - 1)];
      const b = points[Math.min(count - 1, i + 1)];
      const p = points[i];
      let tx = b[0] - a[0];
      let ty = b[1] - a[1];
      let tz = b[2] - a[2];
      const long = Math.sqrt(tx * tx + ty * ty + tz * tz) || 1;
      tx /= long;
      ty /= long;
      tz /= long;
      if (i === 0) {
        if (Math.abs(ty) > 0.9) [sx, sy, sz] = [0, -tz, ty];
        else [sx, sy, sz] = [tz, 0, -tx];
      } else {
        // The spokes go along through a bend, so that the bar does not twist.
        const along = sx * tx + sy * ty + sz * tz;
        sx -= tx * along;
        sy -= ty * along;
        sz -= tz * along;
      }
      const l = Math.sqrt(sx * sx + sy * sy + sz * sz) || 1;
      sx /= l;
      sy /= l;
      sz /= l;
      const [ox, oy, oz] = [ty * sz - tz * sy, tz * sx - tx * sz, tx * sy - ty * sx];
      const size = r + ((end - r) * i) / Math.max(1, count - 1);
      for (let k = 0; k < sides; k++) {
        const turn = (k / sides) * Math.PI * 2;
        const c = Math.cos(turn);
        const d = Math.sin(turn);
        const nx = sx * c + ox * d;
        const ny = sy * c + oy * d;
        const nz = sz * c + oz * d;
        this.corner(p[0] + nx * size, p[1] + ny * size, p[2] + nz * size, nx, ny, nz, 0, 0, of, null);
      }
      if (i === 0) continue;
      const ring = first + i * sides;
      for (let k = 0; k < sides; k++) {
        const m = (k + 1) % sides;
        this.join(ring - sides + k, ring - sides + m, ring + m, ring + k);
      }
    }
  }

  /** A body that is round about an upright line, from (radius, height) points below to above. */
  lathe(x: number, y: number, z: number, profile: readonly (readonly [number, number])[], sides: number, of: Paint | ((k: number) => Paint)): void {
    const paintOf = typeof of === "function" ? of : (): Paint => of;
    for (let i = 0; i + 1 < profile.length; i++) {
      const [[r0, y0], [r1, y1]] = [profile[i], profile[i + 1]];
      const [rise, back] = [y1 - y0, r0 - r1];
      for (let k = 0; k < sides; k++) {
        // Clockwise seen from above, so that the corners run counter-clockwise from outside.
        const [a, b] = [(-k / sides) * Math.PI * 2, (-(k + 1) / sides) * Math.PI * 2];
        const [ca, sa, cb, sb] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b)];
        this.quad(
          [x + ca * r0, y + y0, z + sa * r0, x + cb * r0, y + y0, z + sb * r0, x + cb * r1, y + y1, z + sb * r1, x + ca * r1, y + y1, z + sa * r1],
          [ca * rise, back, sa * rise, cb * rise, back, sb * rise, cb * rise, back, sb * rise, ca * rise, back, sa * rise],
          paintOf(k),
        );
      }
    }
  }

  ball(x: number, y: number, z: number, r: number, of: Paint, sides = 10, rows = 6): void {
    const first = this.corners;
    this.need((rows + 1) * sides, rows * sides * 6);
    for (let i = 0; i <= rows; i++) {
      const wide = Math.sin((i / rows) * Math.PI);
      const up = -Math.cos((i / rows) * Math.PI);
      for (let k = 0; k < sides; k++) {
        // Clockwise seen from above, as in lathe().
        const turn = (-k / sides) * Math.PI * 2;
        const nx = Math.cos(turn) * wide;
        const nz = Math.sin(turn) * wide;
        this.corner(x + nx * r, y + up * r, z + nz * r, nx, up, nz, 0, 0, of, null);
      }
    }
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < sides; k++) {
        const [a, m] = [first + i * sides + k, first + i * sides + ((k + 1) % sides)];
        // At the poles one side of the four is a point.
        if (i === 0) this.triangle(a, m + sides, a + sides);
        else if (i === rows - 1) this.triangle(a, m, a + sides);
        else this.join(a, m, m + sides, a + sides);
      }
  }

  get triangles(): number {
    return this.indices / 3;
  }

  geometry(): BufferGeometry {
    const { corners } = this;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.position.slice(0, corners * 3), 3));
    g.setAttribute("normal", new BufferAttribute(this.normal.slice(0, corners * 4), 4, true));
    g.setAttribute("tone", new BufferAttribute(this.tone.slice(0, corners * 4), 4, true));
    g.setAttribute("info", new BufferAttribute(this.info.slice(0, corners * 4), 4, true));
    g.setAttribute("cell", new BufferAttribute(this.cell.slice(0, corners * 2), 2));
    g.setAttribute("room", new BufferAttribute(this.room.slice(0, corners * 4), 4, true));
    g.setAttribute("light", new BufferAttribute(this.light.slice(0, corners * 4), 4, true));
    g.setIndex(new BufferAttribute(this.index.slice(0, this.indices), 1));
    groupByKind(g, MOTEL_DRAWS);
    return g;
  }

  /** The simple walls that stop the drone, for a Collider. */
  solids(): BufferGeometry {
    const count = this.walled / 3;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.walls.slice(0, this.walled), 3));
    g.setIndex(new BufferAttribute(Uint32Array.from({ length: count }, (_, i) => i), 1));
    return g;
  }
}
