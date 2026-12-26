import { Color, Face, PART, unit, type CourtWriter, type P2, type P3, type Paint } from "./court-writer.ts";

/** What grows in the Spanish court and on its walls, and the pots it grows in. */

const hex = (c: string): Color => new Color(c);
export const GREENS = ["#71913f", "#587a35", "#86a24a", "#4f7239"].map(hex);
export const BLOOMS = ["#c2185f", "#cf3f80", "#a31655", "#b71f6c"].map(hex);
const REDS = ["#c43a26", "#ab241d"].map(hex);
const SAGE = ["#7f9474", "#6d8468", "#8a9c86"].map(hex);
const OLIVE = ["#76835a", "#66744d", "#8a9468"].map(hex);
const LAVENDER = hex("#7d6bb0");
const HEDGE = hex("#557636");
const CYPRESS = hex("#4c6a38");
const ORANGE = hex("#f08a1c");
const BARK: Paint = { part: PART.wood, color: new Color(0.2, 0.14, 0.09) };
const VINE: Paint = { part: PART.wood, color: new Color(0.16, 0.11, 0.07) };
const SOIL: Paint = { part: PART.plain, color: new Color(0.03, 0.018, 0.012) };
export const CLAYS = ["#ffffff", "#fff0dc", "#f0d2b8", "#e8b496", "#d99a7c", "#ffe2bc", "#f6c9a4"].map(hex);
export const TERRACOTTA: Paint = { part: PART.clay, color: new Color(1, 0.95, 0.9) };
const GLAZED: Paint = { part: PART.tile, color: new Color(1, 1, 1), use: 1 };

export type Growing = "agave" | "bush" | "bloom" | "tree";

export class CourtGarden {
  readonly w: CourtWriter;
  readonly rnd: () => number;

  constructor(w: CourtWriter, rnd: () => number) {
    this.w = w;
    this.rnd = rnd;
  }

  pick<T>(from: readonly T[]): T {
    return from[Math.floor(this.rnd() * from.length) % from.length];
  }

  /** A long clay box of geraniums, `out` metres before a wall. */
  trough(face: Face, u0: number, u1: number, y: number, out: number, gap = 0.19): void {
    const { w, rnd } = this;
    w.soft(() => face.box(u0, u1, y, y + 0.2, out, out + 0.2, { ...TERRACOTTA, seed: rnd() }, out > 0.3 ? "" : "u"));
    for (let u = u0 + 0.07; u < u1 - 0.04; u += gap) {
      const [r, tall] = [0.11 + rnd() * 0.05, 0.16 + rnd() * 0.14];
      w.tuft(face.at(u, y + 0.17, out + 0.1), r, tall, this.pick(GREENS), rnd(), 2);
      if (rnd() < 0.75) w.tuft(face.at(u + 0.03, y + 0.17 + tall * 0.6, out + 0.12), r * 0.65, 0.12, this.pick(REDS), rnd(), 2);
    }
  }

  pot([x, y, z]: P3, r: number, tall: number, what: Growing): void {
    const { w, rnd } = this;
    const line: P2[] = [[r * 0.62, y], [r * 0.95, y + tall * 0.8], [r, y + tall * 0.82], [r, y + tall], [r * 0.86, y + tall * 0.93]];
    const top = y + tall * 0.9;
    const sides = 10;
    w.soft(() => {
      w.lathe(x, z, line, sides, rnd() < 0.35 ? GLAZED : { ...TERRACOTTA, color: this.pick(CLAYS), seed: rnd() }, 0.6);
      w.poly(Array.from({ length: sides }, (_, i): P3 => [x + Math.cos((i / sides) * -6.283) * r * 0.86, top, z + Math.sin((i / sides) * -6.283) * r * 0.86]), [0, 1, 0], SOIL);
    });
    w.stopBox([x - r * 0.8, x + r * 0.8], [y, y + tall], [z - r * 0.8, z + r * 0.8], "u");
    if (what === "agave") return this.agave([x, top, z], r * 2.1);
    if (what === "tree") return this.tree([x, top, z], 1.5 + rnd() * 0.5);
    w.tuft([x, top, z], r * 1.2, r * 2.4 + rnd() * 0.2, this.pick(GREENS), rnd());
    w.tuft([x + r * 0.2, top + r * 0.4, z], r * 1.3, r * 2.2, this.pick(what === "bloom" ? BLOOMS : GREENS), rnd());
  }

  /** A rosette of stiff leaves. */
  agave([x, y, z]: P3, r: number, count = 18): void {
    const { w, rnd } = this;
    const paint: Paint = { part: PART.plain, color: this.pick(SAGE), seed: rnd() };
    w.soft(() => {
      for (let i = 0; i < count; i++) {
        const t = i / count;
        const a = i * 2.4;
        const rise = 1.45 - t * 1.1;
        const long = r * (0.62 + t * 0.4);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const p = (along: number, side: number, sag: number): P3 => [x + c * Math.cos(rise) * along - s * side, y + Math.sin(rise) * along - sag, z + s * Math.cos(rise) * along + c * side];
        const n = unit([-c * Math.sin(rise), Math.cos(rise), -s * Math.sin(rise)]);
        const half = r * 0.13;
        w.poly([p(0, 0, 0), p(long * 0.45, half, -r * 0.03), p(long, 0, r * 0.04), p(long * 0.45, -half, -r * 0.03)], n, paint);
      }
    });
  }

  /** A round crown of leaves. */
  private crown([x, y, z]: P3, r: number, high: number, lumps: number, color: Color, fruit = 0): void {
    const { w, rnd } = this;
    for (let i = 0; i < lumps; i++) {
      const [a, h] = [i * 2.4, 1 - (2 * (i + 0.5)) / lumps];
      const o = Math.sqrt(1 - h * h) * r * 0.7;
      w.tuft([x + Math.cos(a) * o, y + h * high * 0.4 - r * 0.45, z + Math.sin(a) * o], r * 0.72, r * 1.05, color, rnd());
      if (i < fruit) w.tuft([x + Math.cos(a) * r, y + h * high * 0.42, z + Math.sin(a) * r], 0.055, 0.1, ORANGE, rnd(), 2);
    }
  }

  /** A small tree: a stem and one round crown. `fruit` counts its oranges. */
  tree([x, y, z]: P3, tall: number, fruit = 0): void {
    const { w } = this;
    w.tube([[x, y, z], [x + 0.03, y + tall * 0.55, z + 0.02]], 0.02 + tall * 0.018, 5, BARK);
    this.crown([x, y + tall * 0.72, z], tall * 0.29, tall * 0.55, tall > 2 ? 16 : 10, this.pick(GREENS), fruit);
  }

  /** The old olive tree: a bent stem that parts, and a crown of several clouds. */
  olive([x, y, z]: P3, tall: number): void {
    const { w, rnd } = this;
    const fork: P3 = [x + 0.25, y + tall * 0.36, z + 0.1];
    w.tube([[x - 0.1, y, z], [x + 0.12, y + tall * 0.18, z - 0.08], fork], 0.17, 7, BARK);
    for (let k = 0; k < 6; k++) {
      const a = k * 1.05 + 0.4;
      const far = k === 5 ? 0.2 : 1;
      const end: P3 = [fork[0] + Math.cos(a) * tall * 0.27 * far, y + tall * (0.6 + rnd() * 0.12 + (k === 5 ? 0.14 : 0)), fork[2] + Math.sin(a) * tall * 0.27 * far];
      w.soft(() => w.tube([fork, [(fork[0] + end[0]) / 2, (fork[1] + end[1]) / 2 - 0.1, (fork[2] + end[2]) / 2], end], 0.06, 5, BARK));
      this.crown([end[0], end[1] + 0.25, end[2]], tall * 0.2, tall * 0.34, 15, this.pick(OLIVE));
    }
  }

  cypress([x, y, z]: P3, tall: number, wide = 0.62): void {
    const { w, rnd } = this;
    const rows = 13;
    for (let k = 0; k < rows; k++) {
      const t = k / rows;
      const r = wide * Math.sin(Math.min(1, t * 2.4 + 0.3) * 1.57) * (1.02 - t);
      w.tuft([x, y + tall * t * 0.92, z], Math.max(0.1, r), tall * 0.15, CYPRESS, rnd(), 4);
    }
  }

  /** A bougainvillea on a wall, along a line from its foot. */
  climber(face: Face, line: readonly P2[], wide: number, share = 0.56, step = 0.17): void {
    const { w, rnd } = this;
    w.soft(() => w.tube(line.map(([u, y]) => face.at(u, y, 0.04)), 0.025, 4, VINE));
    for (let i = 1; i < line.length; i++) {
      const [[a, ya], [b, yb]] = [line[i - 1], line[i]];
      const long = Math.hypot(b - a, yb - ya);
      for (let s = 0; s < long; s += step) {
        const t = s / long;
        const full = wide * (0.45 + 0.55 * ((i - 1 + t) / (line.length - 1)));
        for (let k = 0; k < 2; k++) {
          const [u, y] = [a + (b - a) * t + (rnd() - 0.5) * full * 1.6, ya + (yb - ya) * t + (rnd() - 0.5) * full * 1.3];
          const r = 0.17 + rnd() * 0.15;
          w.tuft(face.at(u, y, 0.06 + rnd() * 0.18), r, r * 1.4, this.pick(rnd() < share ? BLOOMS : GREENS), rnd(), 2);
        }
      }
    }
  }

  /** Flowers and leaves that lie over an edge and hang down before it. */
  overhang(face: Face, u: number, y: number, wide: number, drop: number, count: number): void {
    const { w, rnd } = this;
    for (let i = 0; i < count; i++) {
      const off = (rnd() + rnd() - 1) * wide;
      const down = rnd() * drop * (1 - Math.abs(off) / (wide * 1.1));
      w.tuft(face.at(u + off, y - down, down > 0.15 ? 0.05 + rnd() * 0.14 : (rnd() - 0.7) * 0.5), 0.14 + rnd() * 0.12, 0.26, this.pick(rnd() < 0.58 ? BLOOMS : GREENS), rnd(), 2);
    }
  }

  /** A low hedge of box around a bed, with an open middle. */
  hedge(x: P2, z: P2, y: number, high = 0.42, thick = 0.34): void {
    const { w, rnd } = this;
    const sides: [P2, P2][] = [
      [x, [z[0], z[0] + thick]],
      [x, [z[1] - thick, z[1]]],
      [[x[0], x[0] + thick], [z[0] + thick, z[1] - thick]],
      [[x[1] - thick, x[1]], [z[0] + thick, z[1] - thick]],
    ];
    for (const [a, b] of sides) {
      w.block([a[0] + 0.03, a[1] - 0.03], [y, y + high - 0.04], [b[0] + 0.03, b[1] - 0.03], { part: PART.leaves, color: HEDGE, use: 1, open: 0.8 }, "u", 0.5);
      const long = a[1] - a[0] > b[1] - b[0];
      const [from, to] = long ? a : b;
      for (let s = from + 0.15; s < to; s += 0.3) {
        const m = (long ? b[0] + b[1] : a[0] + a[1]) / 2;
        w.tuft(long ? [s, y + high * 0.45, m] : [m, y + high * 0.45, s], 0.2, high * 0.62, HEDGE, rnd(), 2);
      }
    }
  }

  /** Loose plants over a bed. */
  bed(x: P2, z: P2, y: number, count: number, kinds: readonly ("sage" | "lavender" | "bloom" | "green")[]): void {
    const { w, rnd } = this;
    for (let i = 0; i < count; i++) {
      const at: P3 = [x[0] + rnd() * (x[1] - x[0]), y, z[0] + rnd() * (z[1] - z[0])];
      const kind = this.pick(kinds);
      const r = 0.2 + rnd() * 0.18;
      w.tuft(at, r, r * 1.5, kind === "sage" ? this.pick(SAGE) : this.pick(GREENS), rnd(), 3);
      if (kind === "lavender") w.tuft([at[0], y + r * 0.8, at[2]], r * 0.85, r * 1.2, LAVENDER, rnd(), 3);
      if (kind === "bloom") w.tuft([at[0], y + r, at[2]], r * 0.75, r * 0.8, this.pick(rnd() < 0.5 ? REDS : BLOOMS), rnd(), 2);
    }
  }

  /** A round, ribbed cactus or a tall one. */
  cactus([x, y, z]: P3, r: number, tall: number): void {
    const { w } = this;
    const paint: Paint = { part: PART.plain, color: hex("#5e7a4a"), seed: this.rnd() };
    w.soft(() => w.lathe(x, z, [[r * 0.7, y - 0.03], [r, y + tall * 0.3], [r * 0.95, y + tall * 0.7], [r * 0.55, y + tall * 0.95], [0.01, y + tall]], 8, paint));
  }

  rock([x, y, z]: P3, r: number, seed: number): void {
    const { w } = this;
    const paint: Paint = { part: PART.stucco, color: new Color(0.42, 0.33, 0.25), seed };
    const at = (k: number, up: number, size: number): P3 => {
      const a = k * 1.257 + seed * 6;
      const s = r * size * (0.8 + 0.35 * Math.sin(k * 2.7 + seed * 40));
      return [x + Math.cos(a) * s, y + up * r, z + Math.sin(a) * s * 0.8];
    };
    w.soft(() => {
      for (let k = 0; k < 5; k++) {
        const next = (k + 1) % 5;
        const a = (k + 0.5) * 1.257 + seed * 6;
        w.poly([at(k, -0.05, 1), at(next, -0.05, 1), at(next, 0.4, 0.86), at(k, 0.4, 0.86)], unit([Math.cos(a), 0.3, Math.sin(a)]), paint);
        w.poly([at(k, 0.4, 0.86), at(next, 0.4, 0.86), [x, y + r * 0.62, z]], unit([Math.cos(a) * 0.4, 1, Math.sin(a) * 0.4]), paint);
      }
    });
  }
}
