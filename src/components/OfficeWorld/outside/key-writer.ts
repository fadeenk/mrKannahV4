import { BufferAttribute, BufferGeometry, Color, Vector3 } from "three";
import type { Point3 } from "./shape-writer.ts";

export type Cell = readonly [number, number, number, number];

/** How a corner of a key looks. What `kind` and `cell` mean is for the material of each landmark to say. */
export type Skin = {
  /** Its paint by day. */
  color: Color;
  /** Its own light at night, linear. */
  glow?: Color;
  kind?: number;
  /** Four numbers that the shader draws a pattern from. A function gets the place along (u) and up (v) of the shape. */
  cell?: Cell | ((u: number, v: number) => Cell);
  /** For parts that turn with the wheel: the middle they hang from, and 1 when they turn over themselves as well. */
  arm?: readonly [x: number, y: number, own: number];
};

const DARK = new Color(0, 0, 0);
const NO_CELL: Cell = [0, 0, 0, 0];
const NO_ARM = [0, 0, 0] as const;
const TAU = Math.PI * 2;
const OUT = new Vector3();

const sub = (a: Point3, b: Point3): Vector3 => new Vector3(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Gathers the shapes of one landmark, with a pattern on each corner, into one geometry. */
export class KeyWriter {
  private count = 0;
  private room: number;
  private position: Float32Array<ArrayBuffer>;
  private normal: Int8Array<ArrayBuffer>;
  private tone: Uint8Array<ArrayBuffer>;
  private glow: Float32Array<ArrayBuffer>;
  private cell: Float32Array<ArrayBuffer>;
  private arm: Float32Array<ArrayBuffer>;
  private readonly index: number[] = [];

  /** `room` corners fit in before it has to grow. */
  constructor(room = 4096) {
    this.room = room;
    this.position = new Float32Array(room * 3);
    this.normal = new Int8Array(room * 4);
    this.tone = new Uint8Array(room * 4);
    this.glow = new Float32Array(room * 4);
    this.cell = new Float32Array(room * 4);
    this.arm = new Float32Array(room * 3);
  }

  private grow(): void {
    this.room *= 2;
    const { position, normal, tone, glow, cell, arm } = this;
    this.position = new Float32Array(this.room * 3);
    this.normal = new Int8Array(this.room * 4);
    this.tone = new Uint8Array(this.room * 4);
    this.glow = new Float32Array(this.room * 4);
    this.cell = new Float32Array(this.room * 4);
    this.arm = new Float32Array(this.room * 3);
    this.position.set(position);
    this.normal.set(normal);
    this.tone.set(tone);
    this.glow.set(glow);
    this.cell.set(cell);
    this.arm.set(arm);
  }

  corner(p: Point3, n: Vector3, skin: Skin, u = 0, v = 0): number {
    const { color, glow = DARK, kind = 0, cell = NO_CELL, arm = NO_ARM } = skin;
    if (this.count === this.room) this.grow();
    const at = this.count++;
    const [i3, i4] = [at * 3, at * 4];
    const own = typeof cell === "function" ? cell(u, v) : cell;
    for (let k = 0; k < 3; k++) {
      this.position[i3 + k] = p[k];
      this.arm[i3 + k] = arm[k];
    }
    for (let k = 0; k < 4; k++) this.cell[i4 + k] = own[k];
    this.normal[i4] = Math.round(n.x * 127);
    this.normal[i4 + 1] = Math.round(n.y * 127);
    this.normal[i4 + 2] = Math.round(n.z * 127);
    this.tone[i4] = Math.sqrt(color.r) * 255;
    this.tone[i4 + 1] = Math.sqrt(color.g) * 255;
    this.tone[i4 + 2] = Math.sqrt(color.b) * 255;
    this.tone[i4 + 3] = 255;
    this.glow[i4] = glow.r;
    this.glow[i4 + 1] = glow.g;
    this.glow[i4 + 2] = glow.b;
    this.glow[i4 + 3] = kind;
    return at;
  }

  triangle(a: number, b: number, c: number): void {
    this.index.push(a, b, c);
  }

  /** A flat face, counter-clockwise from outside. The pattern runs from corner 0 (0, 0) over 1 (1, 0) to 2 (1, 1) and 3 (0, 1). */
  face(corners: readonly Point3[], skin: Skin, uv: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [1, 1], [0, 1]]): void {
    const n = sub(corners[1], corners[0]).cross(sub(corners[2], corners[0])).normalize();
    const at = corners.map((p, i) => this.corner(p, n, skin, ...uv[i]));
    for (let i = 2; i < at.length; i++) this.index.push(at[0], at[i - 1], at[i]);
  }

  box(x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], skin: Skin): void {
    const [[x0, x1], [y0, y1], [z0, z1]] = [x, y, z];
    this.face([[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], skin);
    this.face([[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], skin);
    this.face([[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], skin);
    this.face([[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], skin);
    this.face([[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], skin);
    this.face([[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], skin);
  }

  /**
   * A smooth skin over rings of equally many places, each ring counter-clockwise seen from the end. Its pattern runs
   * around (u, 0 to 1) and from ring to ring (v, 0 to 1). `closed` false leaves the seam open.
   */
  loft(rings: readonly (readonly Point3[])[], skin: Skin, closed = true): void {
    const around = rings[0].length;
    const last = rings.length - 1;
    const wrap = (i: number): number => (closed ? (i + around) % around : Math.max(0, Math.min(around - 1, i)));
    const steps = closed ? around : around - 1;
    const first = this.count;
    // Plain numbers and one vector for all: this runs for most corners of the row while the page starts.
    for (let j = 0; j <= last; j++) {
      const [ring, above, below] = [rings[j], rings[Math.min(last, j + 1)], rings[Math.max(0, j - 1)]];
      for (let i = 0; i <= steps; i++) {
        const own = wrap(i);
        const [p, q, r, s] = [ring[wrap(i + 1)], ring[wrap(i - 1)], above[own], below[own]];
        const [ax, ay, az] = [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
        const [ux, uy, uz] = [r[0] - s[0], r[1] - s[1], r[2] - s[2]];
        OUT.set(ay * uz - az * uy, az * ux - ax * uz, ax * uy - ay * ux).normalize();
        this.corner(ring[own], OUT, skin, i / steps, j / Math.max(1, last));
      }
    }
    for (let j = 0; j < last; j++)
      for (let i = 0; i < steps; i++) {
        const a = first + j * (steps + 1) + i;
        const d = a + steps + 1;
        this.index.push(a, a + 1, d + 1, a, d + 1, d);
      }
  }

  /** A tube through places, round and without gaps at its joints. `r` may change along it. */
  tube(points: readonly Point3[], r: number | ((t: number) => number), skin: Skin, sides = 6, closed = false): void {
    const n = points.length;
    const radius = typeof r === "number" ? (): number => r : r;
    const turns = Array.from({ length: sides }, (_, k): readonly [number, number] => [Math.cos((k / sides) * TAU), Math.sin((k / sides) * TAU)]);
    const [side, ahead, up] = [new Vector3(), new Vector3(), new Vector3()];
    const rings = points.map((p, i): Point3[] => {
      const next = points[closed ? (i + 1) % n : Math.min(n - 1, i + 1)];
      const before = points[closed ? (i - 1 + n) % n : Math.max(0, i - 1)];
      ahead.set(next[0] - before[0], next[1] - before[1], next[2] - before[2]).normalize();
      if (i === 0) side.set(Math.abs(ahead.y) > 0.9 ? 1 : 0, Math.abs(ahead.y) > 0.9 ? 0 : 1, 0);
      side.addScaledVector(ahead, -side.dot(ahead)).normalize();
      up.crossVectors(ahead, side);
      const q = radius(n === 1 ? 0 : i / (n - 1));
      return turns.map(([a, b]): Point3 => {
        const [c, s] = [a * q, b * q];
        return [p[0] + side.x * c + up.x * s, p[1] + side.y * c + up.y * s, p[2] + side.z * c + up.z * s];
      });
    });
    this.loft(closed ? [...rings, rings[0]] : rings, skin);
  }

  /** An upright round body from its outline: pairs of height and radius, from the foot up. */
  drum(x: number, z: number, outline: readonly (readonly [y: number, r: number])[], skin: Skin, sides = 24): void {
    this.loft(
      outline.map(([y, r]) => Array.from({ length: sides }, (_, i): Point3 => [x + Math.cos((-i / sides) * TAU) * r, y, z + Math.sin((-i / sides) * TAU) * r])),
      skin,
    );
  }

  /** A flat round lid that looks up, or down with `up` -1. */
  lid(x: number, y: number, z: number, r: number, skin: Skin, sides = 24, up = 1): void {
    const n = new Vector3(0, up, 0);
    const middle = this.corner([x, y, z], n, skin, 0, 0);
    const rim = Array.from({ length: sides + 1 }, (_, i) => this.corner([x + Math.cos((i / sides) * TAU) * r, y, z + Math.sin((i / sides) * TAU) * r], n, skin, i / sides, 1));
    for (let i = 0; i < sides; i++) this.index.push(middle, ...(up > 0 ? [rim[i + 1], rim[i]] : [rim[i], rim[i + 1]]));
  }

  ball([x, y, z]: Point3, r: number, skin: Skin, around = 12, rows = 8): void {
    const at = Array.from({ length: rows + 1 }, (_, j) => {
      const t = (j / rows) * Math.PI;
      return Array.from({ length: around + 1 }, (_, i) => {
        const p = (i / around) * TAU;
        const n = new Vector3(Math.sin(t) * Math.cos(p), -Math.cos(t), -Math.sin(t) * Math.sin(p));
        return this.corner([x + n.x * r, y + n.y * r, z + n.z * r], n, skin, i / around, j / rows);
      });
    });
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < around; i++) {
        const [a, b, c, d] = [at[j][i], at[j][i + 1], at[j + 1][i + 1], at[j + 1][i]];
        if (j > 0) this.index.push(a, b, c);
        if (j < rows - 1) this.index.push(a, c, d);
      }
  }

  get triangles(): number {
    return this.index.length / 3;
  }

  geometry(withArms = false): BufferGeometry {
    const g = new BufferGeometry();
    const four = this.count * 4;
    g.setAttribute("position", new BufferAttribute(this.position.slice(0, this.count * 3), 3));
    g.setAttribute("normal", new BufferAttribute(this.normal.slice(0, four), 4, true));
    g.setAttribute("tone", new BufferAttribute(this.tone.slice(0, four), 4, true));
    g.setAttribute("glow", new BufferAttribute(this.glow.slice(0, four), 4));
    g.setAttribute("cell", new BufferAttribute(this.cell.slice(0, four), 4));
    if (withArms) g.setAttribute("arm", new BufferAttribute(this.arm.slice(0, this.count * 3), 3));
    g.setIndex(this.index);
    return g;
  }
}
