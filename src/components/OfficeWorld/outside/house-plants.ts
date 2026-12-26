import { Color } from "three";
import { HouseWriter, PART, type Lamp, type Look, NO_LAMP } from "./house-writer.ts";

/** What grows around our house: plants of the desert, drawn from code. */

const colors = (...hex: string[]): Color[] => hex.map((c) => new Color(c));
const AGAVE = colors("#6f8a78", "#7d9683", "#5f7d6c", "#8a9a78");
const GREEN = colors("#5c7040", "#6c7c42", "#4f6338", "#7a8448");
const PALO = colors("#94a35a", "#8a9a4e", "#a3ae68");
const SILVER = colors("#8c9a80", "#9aa58a");
const FROND = colors("#66763f", "#74803f", "#59693a");
const BLOOM = colors("#b8326a", "#c23c7c", "#a82a58");
const GOLD = new Color("#d8bd6e");
const CACTUS = new Color("#66824a");
const TRUNK = new Color("#8a7358");
const BARK = new Color("#737a52");
const DRY = new Color("#a08558");

type Point = readonly [number, number, number];

const pick = <T>(w: HouseWriter, from: readonly T[]): T => from[Math.floor(w.rnd() * from.length)];

/**
 * One small, pointed leaf from `at` toward `to`, folded along its middle, and lit as if it belonged to a bush that
 * faces `out`. A `fine` one has an outline of six points, the other one of four.
 */
function leaf(w: HouseWriter, at: Point, to: Point, long: number, wide: number, out: Point, color: Color, fine: boolean): void {
  const size = long / (Math.hypot(to[0], to[1], to[2]) || 1);
  const [dx, dy, dz] = [to[0] * size, to[1] * size, to[2] * size];
  const [rx, ry, rz] = [w.rnd() - 0.5, w.rnd() - 0.5, w.rnd() - 0.5];
  let [sx, sy, sz] = [dy * rz - dz * ry, dz * rx - dx * rz, dx * ry - dy * rx];
  const k = (wide * 0.5) / (Math.hypot(sx, sy, sz) || 1);
  [sx, sy, sz] = [sx * k, sy * k, sz * k];
  // Up from the leaf: its two halves rise from the fold by a third of their width.
  const [ux, uy, uz] = [sy * dz - sz * dy, sz * dx - sx * dz, sx * dy - sy * dx].map((v) => (v / long) * 0.35);
  const side = (along: number, off: number): Point => [at[0] + dx * along + sx * off + ux, at[1] + dy * along + sy * off + uy, at[2] + dz * along + sz * off + uz];
  const tip: Point = [at[0] + dx, at[1] + dy - long * 0.16, at[2] + dz];
  const dark = w.rnd() * 0.3 - 0.25;
  const look: Look = { part: PART.blade, color };
  const tilt = 0.5 / (wide * 0.5);
  const lean = (s: number): number[] => {
    const [nx, ny, nz] = [out[0] - sx * s * tilt, out[1] - sy * s * tilt, out[2] - sz * s * tilt];
    const unit = 1 / Math.hypot(nx, ny, nz);
    return [nx * unit, ny * unit, nz * unit];
  };
  if (!fine) {
    w.quad([...at, ...side(0.42, 1), ...tip, ...side(0.42, -1)], [...lean(0), ...lean(1), ...lean(0), ...lean(-1)], look, [0.5, dark, 0.5, dark + 0.3, 0.5, dark + 0.5, 0.5, dark + 0.2]);
    return;
  }
  for (const s of [1, -1]) w.quad([...at, ...side(0.3, s), ...side(0.66, s * 0.74), ...tip], lean(s), look, [0.5, dark, 0.5, dark + 0.26, 0.5, dark + 0.4, 0.5, dark + 0.5]);
}

/** A rosette of stiff, pointed leaves, one metre in radius. `spiky` makes the thin leaves of a desert spoon. */
function drawAgave(w: HouseWriter, count: number, spiky: boolean): void {
  const color = pick(w, spiky ? SILVER : AGAVE);
  for (let i = 0; i < count; i++) {
    const t = i / count;
    const a = i * 2.39996;
    const rise = spiky ? 1.35 - t * 1.25 : 1.3 - t * 1.0;
    const long = (spiky ? 1.05 : 0.72 + t * 0.42) * (0.92 + w.rnd() * 0.16);
    const wide = spiky ? 0.045 : 0.13 + t * 0.05;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const point = (along: number, side: number, up = 0): number[] => {
      const flat = Math.cos(rise) * along * long;
      const curl = (spiky ? -0.1 : 0.16) * along * along * long;
      return [c * flat - s * side, Math.sin(rise) * along * long + curl + up, s * flat + c * side];
    };
    const look: Look = { part: PART.blade, color, seed: w.rnd() };
    const n = [-c * Math.sin(rise), Math.cos(rise) + 0.25, -s * Math.sin(rise)];
    const lean = (k: number): number[] => [n[0] - s * k * 0.55, n[1], n[2] + c * k * 0.55];
    const [foot, ridge, tip] = [point(0.03, 0), point(0.45, 0, -wide * 0.35), point(1, 0)];
    const [l, q] = [point(0.42, wide), point(0.42, -wide)];
    w.quad([...foot, ...ridge, ...tip, ...l], [...lean(0.2), ...lean(0.2), ...n, ...lean(-1)].map((v) => v * 0.8), look, [0, 0, 0, 0.45, 0, 1, 1, 0.45]);
    w.quad([...foot, ...q, ...tip, ...ridge], [...lean(-0.2), ...lean(1), ...n, ...lean(-0.2)].map((v) => v * 0.8), look, [0, 0, 1, 0.45, 0, 1, 0, 0.45]);
  }
}

/** A golden barrel cactus, one metre in radius: a ball with ribs, and from close by with spines along them. */
function drawBarrel(w: HouseWriter, close: boolean): void {
  const [ribs, rows] = [close ? 15 : 10, close ? 7 : 4];
  const at = (i: number, j: number): [number[], number[]] => {
    const [a, t] = [(i / ribs) * Math.PI, (j / rows) * Math.PI * 0.88 + 0.06];
    const [sn, cs] = [Math.sin(t), Math.cos(t)];
    const k = i % 2 ? 0.9 : 1.02;
    return [[Math.cos(a) * sn * k, 0.86 + cs * 0.94, Math.sin(a) * sn * k], [Math.cos(a) * sn, cs, Math.sin(a) * sn]];
  };
  const body: Look = { part: PART.blade, color: CACTUS };
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < ribs * 2; i++) {
      const four = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      const [p, q] = i % 2 ? [0.2, 0.7] : [0.7, 0.2];
      w.quad(four.flatMap((v) => v[0]), four.flatMap((v) => v[1]), body, [0.5, p, 0.5, q, 0.5, q, 0.5, p]);
    }
  const spine: Look = { part: PART.blade, color: GOLD };
  for (let i = 0; i < ribs * 2; i += 2)
    for (let j = close ? 0.4 : 0.5; j < rows * 0.8; j += close ? 0.62 : 1) {
      const [p, n] = at(i, j);
      const long = close ? 0.2 : 0.16;
      const [tx, tz] = [-Math.sin((i / ribs) * Math.PI), Math.cos((i / ribs) * Math.PI)];
      for (const s of close ? [-1, 1] : [0]) {
        const tip = [p[0] + (n[0] * 0.7 + tx * s * 0.8) * long, p[1] + (n[1] * 0.7 + 0.25) * long, p[2] + (n[2] * 0.7 + tz * s * 0.8) * long];
        const half = close ? 0.03 : 0.07;
        w.quad([p[0] - tx * half, p[1] - half, p[2] - tz * half, p[0] + tx * half, p[1] - half, p[2] + tz * half, ...tip, ...tip], n, spine, [0.5, 0.5, 0.5, 0.5, 0.5, 0.95, 0.5, 0.95]);
      }
    }
}

/** A bush of single leaves, `r` metres in radius; `blooms` is the share of its outer leaves that are blossom. One that is not `fine` has fewer, larger leaves. */
function drawBush(w: HouseWriter, r: number, tall: number, blooms: number, fine: boolean): void {
  const size = fine ? 1 : 1.75;
  const [green, bloom] = [pick(w, GREEN), pick(w, BLOOM)];
  for (let i = 0; i < 6; i++) {
    const a = w.rnd() * 6.3;
    const [ex, ez] = [Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6];
    w.quad([-0.004, 0, 0, 0.004, 0, 0, ex + 0.003, tall * 0.75, ez, ex - 0.003, tall * 0.75, ez], [0, 0.3, 0.95], { part: PART.blade, color: BARK }, [0.5, -0.4, 0.5, -0.4, 0.5, 0, 0.5, 0]);
  }
  const count = Math.round(fine ? 60 + r * tall * 1300 : 30 + r * tall * 420);
  for (let i = 0; i < count; i++) {
    const [a, up] = [w.rnd() * Math.PI * 2, w.rnd() ** 0.8];
    const ring = Math.sqrt(1 - (up * 2 - 1) ** 2 * 0.86);
    const shell = 0.45 + 0.55 * Math.sqrt(w.rnd());
    const out: Point = [Math.cos(a) * ring, up * 1.3 - 0.25, Math.sin(a) * ring];
    const at: Point = [out[0] * r * shell, tall * (0.12 + 0.86 * up), out[2] * r * shell];
    const isBloom = shell > 0.75 && up > 0.35 && w.rnd() < blooms;
    const to: Point = [out[0] + (w.rnd() - 0.5) * 1.3, out[1] + 0.35 + (w.rnd() - 0.5) * 1.1, out[2] + (w.rnd() - 0.5) * 1.3];
    leaf(w, at, to, (isBloom ? 0.03 : 0.056) * size * (0.75 + w.rnd() * 0.5), (isBloom ? 0.024 : 0.026) * size, [out[0] * 0.42, 0.75, out[2] * 0.42], isBloom ? bloom : green, fine);
  }
}

/** One string of leaves that hangs down `long` metres. */
function drawString(w: HouseWriter, long: number, blooms: number, fine: boolean): void {
  const size = fine ? 1 : 1.9;
  const [green, bloom] = [pick(w, GREEN), pick(w, BLOOM)];
  const lean = (w.rnd() - 0.5) * 0.16;
  for (let v = -0.05; v < long; v += 0.03 * size) {
    const isBloom = w.rnd() < blooms;
    const at: Point = [lean * Math.max(0, v), -v, 0.018 + w.rnd() * 0.035];
    leaf(w, at, [(w.rnd() - 0.5) * 2, -0.8, 0.5 + w.rnd() * 0.5], (isBloom ? 0.028 : 0.048) * size, (isBloom ? 0.022 : 0.025) * size, [(w.rnd() - 0.5) * 0.5, 0.4, 0.85], isBloom ? bloom : green, fine);
  }
}

/** A sprig of a climber before a wall behind z = 0: some leaves, or a bunch of blossom. */
function drawSprig(w: HouseWriter, isBloom: boolean, fine: boolean): void {
  const color = pick(w, isBloom ? BLOOM : GREEN);
  for (let k = 0; k < 7; k++) {
    const [x, y] = [(w.rnd() + w.rnd() - 1) * 0.075, (w.rnd() - 0.5) * 0.1];
    const at: Point = [x, y, w.rnd() * 0.07 * (1 - Math.abs(x) * 6)];
    const to: Point = [x * 14 + (w.rnd() - 0.5) * 1.2, 0.35 + (w.rnd() - 0.6) * 1.4, 0.3 + w.rnd() * 0.5];
    leaf(w, at, to, (isBloom ? 0.032 : 0.06) * (0.75 + w.rnd() * 0.5), isBloom ? 0.027 : 0.034, [x * 5, 0.42, 0.88], color, fine);
  }
}

/** Arched fronds around the top of a palm, `long` metres long; the material cuts them into leaflets. */
function drawCrown(w: HouseWriter, long: number): void {
  const count = 34;
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const a = i * 2.39996;
    const rise = 1.35 - t * 1.75;
    const sag = 0.3 + t * 0.32;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const look: Look = { part: PART.frond, color: pick(w, FROND), seed: w.rnd() };
    const spine = (k: number): [number, number] => [Math.cos(rise) * k * long + 0.1, Math.sin(rise) * k * long - sag * k * k * long];
    const breadth = (k: number): number => 0.36 * Math.sin(Math.PI * Math.min(1, 0.14 + k * 0.86)) ** 0.7 + 0.03;
    const steps = 4;
    for (let k = 0; k < steps; k++) {
      const [k0, k1] = [k / steps, (k + 1) / steps];
      const [[f0, h0], [f1, h1]] = [spine(k0), spine(k1)];
      for (const side of [-1, 1]) {
        const [b0, b1] = [breadth(k0) * side, breadth(k1) * side];
        const p = (f: number, h: number, b: number): number[] => [c * f - s * b, h - Math.abs(b) * 0.55, s * f + c * b];
        const n = [-s * side * 0.45 - c * 0.2, 0.85, c * side * 0.45 - s * 0.2];
        w.quad([...p(f0, h0, 0), ...p(f0, h0, b0), ...p(f1, h1, b1), ...p(f1, h1, 0)], n, look, [0, k0, 1, k0, 1, k1, 0, k1]);
      }
    }
  }
}

/** The outer twigs of a palo verde: small leaves in the air, half a metre around its middle. */
function drawSpray(w: HouseWriter): void {
  const color = pick(w, PALO);
  for (let i = 0; i < 52; i++) {
    const [a, up] = [w.rnd() * Math.PI * 2, w.rnd() * 2 - 1];
    const r = 0.5 * Math.cbrt(w.rnd());
    const flat = Math.sqrt(1 - up * up);
    const out: Point = [Math.cos(a) * flat, up, Math.sin(a) * flat];
    const to: Point = [out[0] + w.rnd() - 0.5, out[1] - 0.2 + w.rnd() - 0.5, out[2] + w.rnd() - 0.5];
    leaf(w, [out[0] * r, out[1] * r * 0.8, out[2] * r], to, 0.105 * (0.7 + w.rnd() * 0.6), 0.045, [out[0] * 0.4, 0.75 + up * 0.2, out[2] * 0.4], color, false);
  }
}

/** Lengths of the strings that hang from a planter, metres. */
const STRINGS = [0.16, 0.34, 0.7] as const;
/** Radius and height of a low and a high bush, metres. */
const BUSHES = [
  [0.21, 0.36],
  [0.25, 0.68],
] as const;

/** Sets plants in place. Most kinds are drawn once or twice, and then turned and scaled for each place. */
export class Plants {
  private readonly w: HouseWriter;
  private readonly models = new Map<string, HouseWriter>();

  constructor(w: HouseWriter) {
    this.w = w;
  }

  private pick<T>(from: readonly T[]): T {
    return pick(this.w, from);
  }

  /** One of the `variants` of a kind, drawn when it is first asked for. */
  private one(kind: string, variants: number, draw: (w: HouseWriter) => void): HouseWriter {
    const name = `${kind} ${Math.floor(this.w.rnd() * variants)}`;
    let model = this.models.get(name);
    if (!model) {
      model = new HouseWriter(400, 11 + this.models.size * 7);
      draw(model);
      this.models.set(name, model);
    }
    return model;
  }

  agave(x: number, y: number, z: number, r: number, lamp: Lamp = NO_LAMP, spiky = false): void {
    const { w } = this;
    // Small ones two floors under the drone's air and lower do with fewer leaves.
    const few = r < 0.4 && y < -6;
    const count = spiky ? (few ? 24 : 34) : r > 0.4 ? 24 : few ? 12 : 15;
    const model = this.one(`agave ${count}`, spiky ? 2 : 4, (m) => drawAgave(m, count, spiky));
    w.stamp(model, x, y, z, r, r, w.rnd() * 6.3, lamp);
    this.spikes(x, y, z, r);
  }

  /** The shadow of something pointed: slim boxes that get lower to its sides. */
  private spikes(x: number, y: number, z: number, r: number): void {
    for (let k = -2; k <= 2; k++) {
      const [at, thick] = [k * r * 0.26, r * (0.09 - Math.abs(k) * 0.018)];
      this.w.shade(x + at - thick, x + at + thick, y, y + r * (0.95 - Math.abs(k) * 0.26), z - r * (0.3 - Math.abs(k) * 0.07), z + r * (0.3 - Math.abs(k) * 0.07));
    }
  }

  barrel(x: number, y: number, z: number, r: number, lamp: Lamp = NO_LAMP, close = false): void {
    const { w } = this;
    w.stamp(this.one(`barrel ${close}`, 1, (m) => drawBarrel(m, close)), x, y, z, r, r, w.rnd() * 6.3, lamp);
    w.shade(x - r * 0.9, x + r * 0.9, y + r * 0.4, y + r * 1.3, z - r * 0.8, z + r * 0.8);
    w.shade(x - r * 0.55, x + r * 0.55, y, y + r * 1.7, z - r * 0.5, z + r * 0.5);
  }

  /** A bush of single leaves. The `fine` one is for close by. */
  bush(x: number, y: number, z: number, r: number, tall: number, lamp: Lamp, blooms: number, fine: boolean): void {
    const { w } = this;
    const [wide, high] = BUSHES[tall < 0.5 ? 0 : 1];
    const model = this.one(`bush ${high} ${blooms} ${fine}`, 3, (m) => drawBush(m, wide, high, blooms, fine));
    w.stamp(model, x, y, z, r / wide, tall / high, w.rnd() * 6.3, lamp);
  }

  /** Strings of single leaves that fall over the edge of a planter. */
  strands(x0: number, x1: number, y: number, z: number, fall: number, lamp: Lamp, blooms: number, fine: boolean): void {
    const { w } = this;
    const phase = w.rnd() * 6;
    for (let x = x0; x < x1; x += (0.022 + w.rnd() * 0.036) * (fine ? 1 : 1.8)) {
      const long = fall * (0.5 + 0.38 * Math.sin(x * 4.1 + phase) + (w.rnd() - 0.5) * 0.7);
      if (long < 0.05) continue;
      const near = long < 0.24 ? 0 : long < 0.5 ? 1 : 2;
      const model = this.one(`string ${near} ${blooms} ${fine}`, 3, (m) => drawString(m, STRINGS[near], blooms * 0.5, fine));
      w.stamp(model, x, y, z, 1, long / STRINGS[near], (w.rnd() - 0.5) * 0.8, lamp);
    }
  }

  /** A climber on thin wires, for close by: three stems, sprigs of leaves, and blossom toward its top. */
  vine(x0: number, x1: number, y0: number, y1: number, z: number, lamp: Lamp = NO_LAMP): void {
    const { w } = this;
    const [mid, half] = [(x0 + x1) / 2, (x1 - x0) / 2];
    const stems = [-0.55, 0.05, 0.6].map((k) => (v: number): number => mid + half * (k * (0.35 + 0.75 * v) + 0.16 * Math.sin(v * 7 + k * 9)));
    const bark: Look = { part: PART.blade, color: BARK, lamp };
    for (const [i, stem] of stems.entries()) {
      const top = y0 + (y1 - y0) * [0.86, 1, 0.74][i];
      for (let k = 0; k < 9; k++) {
        const [a, b] = [y0 + ((top - y0) * k) / 9, y0 + ((top - y0) * (k + 1)) / 9];
        const [p, q] = [stem((a - y0) / (y1 - y0)), stem((b - y0) / (y1 - y0))];
        w.quad([p - 0.006, a, z + 0.02, p + 0.006, a, z + 0.02, q + 0.005, b, z + 0.02, q - 0.005, b, z + 0.02], [0, 0.2, 1], bark, [0.5, -0.2, 0.5, -0.2, 0.5, 0, 0.5, 0]);
      }
      const count = (top - y0) * 46;
      for (let k = 0; k < count; k++) {
        const y = y0 + (top - y0) * (k / count) ** 0.92;
        const v = (y - y0) / (y1 - y0);
        const spread = half * 0.5 * (1 - 0.4 * v) * (0.55 + 0.45 * Math.sin(v * 17 + i * 2.1)) + 0.02;
        const isBloom = w.rnd() < Math.max(0, Math.sin(v * 9 + i * 1.7)) * (0.2 + v * 0.75);
        const model = this.one(`sprig ${isBloom} true`, isBloom ? 5 : 8, (m) => drawSprig(m, isBloom, true));
        const size = 0.85 + w.rnd() * 0.35;
        w.stamp(model, stem(v) + (w.rnd() + w.rnd() - 1) * spread, y, z + 0.012 + w.rnd() * 0.015, size, size, (w.rnd() - 0.5) * 0.5, lamp);
      }
    }
  }

  /** A clump of leaves for far away: crossed, bent sheets that the material cuts into leaves. */
  tuft(x: number, y: number, z: number, r: number, tall: number, lamp: Lamp = NO_LAMP, bloom = false): void {
    const { w } = this;
    const color = bloom ? this.pick(BLOOM) : this.pick(GREEN);
    const [seed, sheets] = [w.rnd(), 3];
    for (let k = 0; k < sheets; k++) {
      const a = seed * 6 + (k * Math.PI) / sheets;
      const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
      const corners = [x - c, y, z - s, x + c, y, z + s, x + c * 1.2, y + tall, z + s * 1.2, x - c * 1.2, y + tall, z - s * 1.2];
      w.quad(corners, [-Math.sin(a) * 0.7, 0.62, Math.abs(Math.cos(a)) * 0.7], { part: PART.leaves, color, seed: (seed + k * 0.13) % 1, lamp });
    }
  }

  /** What falls over the edge of a planter far away: sheets side by side, some with blossom. */
  trailing(x0: number, x1: number, y: number, z: number, fall: number, lamp: Lamp = NO_LAMP, blooms = 0): void {
    const { w } = this;
    for (let x = x0; x < x1; ) {
      const wide = 0.26 + w.rnd() * 0.26;
      const long = fall * (0.35 + w.rnd() * 0.75);
      const lean = (w.rnd() - 0.5) * 0.08;
      const out = 0.02 + w.rnd() * 0.05;
      const color = w.rnd() < blooms ? this.pick(BLOOM) : this.pick(GREEN);
      const look: Look = { part: PART.leaves, color, seed: w.rnd(), lamp };
      const end = Math.min(x1 + 0.08, x + wide);
      w.quad([x, y + 0.1, z + out, end, y + 0.1, z + out, end + lean, y - long, z + out + 0.03, x + lean, y - long, z + out + 0.03], [0, 0.45, 0.85], look);
      x += wide * 0.62;
    }
  }

  /** Sprigs that climb a wall, denser at the bottom, with blossom toward the top. */
  climber(x0: number, x1: number, y0: number, y1: number, z: number, lamp: Lamp = NO_LAMP): void {
    const { w } = this;
    const count = (x1 - x0) * (y1 - y0) * 105;
    for (let i = 0; i < count; i++) {
      const [u, v] = [(w.rnd() + w.rnd()) / 2, w.rnd() ** 1.15];
      const sway = Math.sin(v * 8 + 1) * 0.13;
      const isBloom = w.rnd() < 0.12 + v * 0.45 * (0.5 + 0.5 * Math.sin(v * 23));
      const model = this.one(`sprig ${isBloom} false`, isBloom ? 4 : 6, (m) => drawSprig(m, isBloom, false));
      const size = 1.25 + w.rnd() * 0.5;
      const x = x0 + (x1 - x0) * (0.5 + (u - 0.5) * (1.25 - v * 0.45) + sway);
      w.stamp(model, x, y0 + (y1 - y0) * v, z + 0.01 + w.rnd() * 0.02, size, size, (w.rnd() - 0.5) * 0.5, lamp);
    }
  }

  /** A slender date palm: a trunk with rings, and its crown. */
  palm(x: number, y: number, z: number, high: number, lamp: Lamp = NO_LAMP): void {
    const { w } = this;
    const top = y + high;
    w.drum(x, z, y, y + 0.5, 0.3, 0.2, 9, { part: PART.blade, color: TRUNK, seed: 0.2, lamp, use: 1 });
    w.drum(x, z, y + 0.5, top - 0.5, 0.2, 0.17, 9, { part: PART.blade, color: TRUNK, seed: 0.2, lamp, use: 1 });
    w.drum(x, z, top - 0.75, top + 0.05, 0.19, 0.31, 9, { part: PART.blade, color: DRY, seed: 0.6, lamp, use: 1 });
    const size = 0.93 + w.rnd() * 0.14;
    w.stamp(this.one("crown", 2, (m) => drawCrown(m, 2.7)), x, top, z, size, size, w.rnd() * 6.3, lamp);
    w.shade(x - 1.1, x + 1.1, top - 0.6, top + 1, z - 1.1, z + 1.1);
  }

  /** A palo verde: green, forked stems and a light crown. */
  tree(x: number, y: number, z: number, high: number, lamp: Lamp = NO_LAMP): void {
    const { w } = this;
    const crown = high * 0.42;
    for (let k = 0; k < 4; k++) {
      const a = k * 1.7 + w.rnd() * 0.5;
      const [ex, ez] = [x + Math.cos(a) * crown * 0.62, z + Math.sin(a) * crown * 0.5];
      const [mx, mz] = [x + (ex - x) * 0.4, z + (ez - z) * 0.4];
      const rod = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, r0: number, r1: number): void => {
        for (let i = 0; i < 5; i++) {
          const [p, q] = [(i / 5) * Math.PI * 2, ((i + 1) / 5) * Math.PI * 2];
          const [cp, sp, cq, sq] = [Math.cos(p), Math.sin(p), Math.cos(q), Math.sin(q)];
          w.quad([ax + cq * r0, ay, az + sq * r0, ax + cp * r0, ay, az + sp * r0, bx + cp * r1, by, bz + sp * r1, bx + cq * r1, by, bz + sq * r1], [cq, 0, sq, cp, 0, sp, cp, 0, sp, cq, 0, sq], { part: PART.plain, color: BARK, lamp });
        }
      };
      rod(x, y, z, mx, y + high * 0.4, mz, 0.075, 0.05);
      rod(mx, y + high * 0.4, mz, ex, y + high * 0.72, ez, 0.05, 0.022);
    }
    for (let i = 0; i < 80; i++) {
      const [a, t, r] = [w.rnd() * 6.3, w.rnd(), Math.sqrt(w.rnd()) * crown];
      const lift = Math.sqrt(Math.max(0, 1 - (r / crown) ** 2));
      const size = 0.8 + w.rnd() * 0.5;
      w.stamp(this.one("spray", 4, drawSpray), x + Math.cos(a) * r, y + high * 0.62 + lift * high * 0.36 * t, z + Math.sin(a) * r * 0.85, size, size, w.rnd() * 6.3, lamp);
    }
    w.shade(x - crown * 0.7, x + crown * 0.7, y + high * 0.6, y + high * 0.9, z - crown * 0.6, z + crown * 0.6);
  }
}
