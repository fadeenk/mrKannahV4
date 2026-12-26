import { BufferAttribute, BufferGeometry, Color, Sphere, Vector3 } from "three";
import { STREET_Y } from "./layout.ts";
import type { Level } from "./quarter-lots.ts";
import { grown, type V3 } from "./quarter-writer.ts";
import { random } from "./random.ts";

/**
 * Everything that grows in the quarter, and the stones between it, in one geometry of its own. Each plant is drawn
 * a few times as a model around the origin; copies of the models, turned and scaled, make the gardens.
 */

/** What a plant's face is: a leaf that lets light through, bark with rings, the ribs of a cactus, stone. */
export const GROWTH = { leaf: 0, bark: 1, ribs: 2, stone: 3 } as const;
type Growth = (typeof GROWTH)[keyof typeof GROWTH];

const colors = (...hex: string[]): Color[] => hex.map((c) => new Color(c));
const FAN = colors("#66763f", "#5c6f42", "#717f45");
const STOUT = colors("#7b8a58", "#6f8052", "#76854f");
const FEATHER = colors("#6c8350", "#7d8f5b", "#5d7a48");
const DRY = colors("#a88a5d", "#94754c");
const TRUNK = new Color("#8d7760");
const DATE_TRUNK = new Color("#77604a");
/** How a tuft of leaves is cut: into broad leaves or into feathers. A whole face has none. */
const CUT = { none: 0, broad: 1, feather: 2 } as const;
const TREES = {
  mesquite: { leaves: colors("#66754a", "#5a6b41"), cut: CUT.feather, bark: new Color("#5b4535"), wide: 0.62, flat: 0.52, foot: 0.32 },
  verde: { leaves: colors("#8d9a56", "#818f55", "#9d9d52"), cut: CUT.feather, bark: new Color("#73803f"), wide: 0.58, flat: 0.54, foot: 0.3 },
  ash: { leaves: colors("#5b713c", "#4d6538"), cut: CUT.broad, bark: new Color("#6a5646"), wide: 0.4, flat: 0.62, foot: 0.32 },
  sumac: { leaves: colors("#4e6035", "#586838"), cut: CUT.broad, bark: new Color("#5e4b3c"), wide: 0.45, flat: 0.6, foot: 0.26 },
} as const;
export type TreeKind = keyof typeof TREES;
const CYPRESS = new Color("#37482a");
const SHRUBS = colors("#7f8f5e", "#96a07e", "#6f7f45", "#a08f4f");
const BLOOMS = colors("#a65f9a", "#c94f63", "#d99a3c");
/** Leaves and flowers of the climbers on white walls. */
const CLIMBER = colors("#4f6b35", "#c2377f", "#d4569b", "#a92c74");
const AGAVE = colors("#8fa89d", "#7f9a86", "#9db39a");
const CACTUS = colors("#6f8a55", "#7c9460");
const BARREL = new Color("#a5a046");
const ROCK = colors("#a58d74", "#8d7a68", "#b7a48c", "#96694f");

type Leaf = {
  color: Color;
  growth?: Growth;
  sway?: number;
  /** How much light reaches it, 0 to 1. */
  shade?: number;
  /** How strongly a lamp at the plant's foot shines on it, against the rest of the plant. */
  catches?: number;
};

export type Model = { corners: number; position: Float32Array; normal: Int8Array; tone: Uint8Array; mark: Uint8Array; leaf: Uint8Array; index: Uint32Array };

/** Corners and triangles that the gardens need today; more fit too. */
const START = { corners: 270_000, triangles: 172_000 } as const;
const byte = (v: number): number => Math.max(0, Math.min(255, Math.round(v * 255)));

export class PlantWriter {
  private position: Float32Array;
  private normal: Int8Array;
  private tone: Uint8Array;
  private mark: Uint8Array;
  private leaf: Uint8Array;
  private index: Uint32Array;
  private corners = 0;
  private indices = 0;
  private readonly models = new Map<string, Model>();
  private rnd: () => number;
  private r = 0;
  private g = 0;
  private b = 0;
  private catches = 255;
  private growth = 0;
  private shade = 255;
  private sway = 0;
  private cut: number = CUT.none;

  constructor(rnd: () => number, { corners, triangles }: { corners: number; triangles: number } = START) {
    this.rnd = rnd;
    this.position = new Float32Array(corners * 3);
    this.normal = new Int8Array(corners * 4);
    this.tone = new Uint8Array(corners * 4);
    this.mark = new Uint8Array(corners * 4);
    this.leaf = new Uint8Array(corners * 4);
    this.index = new Uint32Array(triangles * 3);
  }

  private pick<T>(from: readonly T[]): T {
    return from[Math.floor(this.rnd() * from.length)];
  }

  private use({ color, growth = GROWTH.leaf, sway = 0, shade = 1, catches = 1 }: Leaf): void {
    this.cut = CUT.none;
    this.r = byte(Math.sqrt(color.r));
    this.g = byte(Math.sqrt(color.g));
    this.b = byte(Math.sqrt(color.b));
    this.catches = byte(catches);
    this.growth = growth * 60;
    this.shade = byte(shade);
    this.sway = Math.min(127, sway * 127);
  }

  private room(corners: number, triangles: number): void {
    this.position = grown(this.position, (this.corners + corners) * 3);
    this.normal = grown(this.normal, (this.corners + corners) * 4);
    this.tone = grown(this.tone, (this.corners + corners) * 4);
    this.mark = grown(this.mark, (this.corners + corners) * 4);
    this.leaf = grown(this.leaf, (this.corners + corners) * 4);
    this.index = grown(this.index, this.indices + triangles * 3);
  }

  private corner(x: number, y: number, z: number, nx: number, ny: number, nz: number, sway = this.sway, u = 0.5, v = 0.5): number {
    const i = this.corners++;
    const { position, normal, tone, mark } = this;
    position[i * 3] = x;
    position[i * 3 + 1] = y;
    position[i * 3 + 2] = z;
    const l = 127 / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
    const o = i * 4;
    normal[o] = nx * l;
    normal[o + 1] = ny * l;
    normal[o + 2] = nz * l;
    normal[o + 3] = sway;
    tone[o] = this.r;
    tone[o + 1] = this.g;
    tone[o + 2] = this.b;
    tone[o + 3] = this.catches;
    mark[o] = this.growth;
    mark[o + 2] = this.shade;
    const { leaf } = this;
    leaf[o] = u * 255;
    leaf[o + 1] = v * 255;
    leaf[o + 2] = this.cut * 100;
    return i;
  }

  private triangle(a: number, b: number, c: number): void {
    const { index } = this;
    index[this.indices++] = a;
    index[this.indices++] = b;
    index[this.indices++] = c;
  }

  /** The model of this name. The first time, `draw` draws it around the origin. */
  protected model(name: string, draw: () => void): Model {
    const known = this.models.get(name);
    if (known) return known;
    this.room(4000, 3000);
    const [corner, index] = [this.corners, this.indices];
    // A model draws its own numbers: who is the first to plant it must not matter.
    const { rnd } = this;
    this.rnd = random([...name].reduce((sum, letter) => Math.imul(sum, 31) + letter.charCodeAt(0), 7));
    draw();
    this.rnd = rnd;
    const [from, to] = [corner, this.corners];
    const made: Model = {
      corners: to - from,
      position: this.position.slice(from * 3, to * 3),
      normal: this.normal.slice(from * 4, to * 4),
      tone: this.tone.slice(from * 4, to * 4),
      mark: this.mark.slice(from * 4, to * 4),
      leaf: this.leaf.slice(from * 4, to * 4),
      index: this.index.slice(index, this.indices).map((i) => i - from),
    };
    this.corners = corner;
    this.indices = index;
    this.models.set(name, made);
    return made;
  }

  /** Puts a copy of a model at a place: turned at random, `wide` and `high` times its size. */
  private put(model: Model, x: number, y: number, z: number, wide: number, high = wide, lit = 0): void {
    const { rnd } = this;
    this.room(model.corners, model.index.length / 3);
    const a = rnd() * 6.283;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const seed = rnd() * 255;
    const light = 0.93 + rnd() * 0.12;
    const { position, normal, tone, mark, leaf, index } = this;
    const from = this.corners;
    const { position: p, normal: n, tone: t, mark: m, index: q, corners } = model;
    for (let i = 0; i < corners; i++) {
      const [e, o, f, w] = [i * 3, (from + i) * 3, i * 4, (from + i) * 4];
      const [px, pz] = [p[e], p[e + 2]];
      position[o] = x + (px * c - pz * s) * wide;
      position[o + 1] = y + p[e + 1] * high;
      position[o + 2] = z + (px * s + pz * c) * wide;
      const [nx, nz] = [n[f], n[f + 2]];
      normal[w] = nx * c - nz * s;
      normal[w + 1] = n[f + 1];
      normal[w + 2] = nx * s + nz * c;
      normal[w + 3] = n[f + 3];
      tone[w] = Math.min(255, t[f] * light);
      tone[w + 1] = Math.min(255, t[f + 1] * light);
      tone[w + 2] = Math.min(255, t[f + 2] * light);
      tone[w + 3] = t[f + 3] * lit;
      mark[w] = m[f];
      mark[w + 1] = seed;
      mark[w + 2] = m[f + 2];
    }
    leaf.set(model.leaf, from * 4);
    for (let i = 0; i < q.length; i++) index[this.indices + i] = q[i] + from;
    this.corners += corners;
    this.indices += q.length;
  }

  /** One of a few models of the same kind. */
  private one(name: string, level: Level, many: number, draw: (n: number) => void): Model {
    const n = Math.floor(this.rnd() * many);
    return this.model(`${name} ${level} ${n}`, () => draw(n));
  }

  /** A tube through points with a radius at each. `round` closes its end. */
  private tube(points: readonly V3[], radii: readonly number[], sides: number, round = false): void {
    let last = -1;
    points.forEach(([x, y, z], k) => {
      const first = this.corners;
      const r = radii[k];
      const next = points[Math.min(points.length - 1, k + 1)];
      const from = points[Math.max(0, k - 1)];
      const [ax, az] = [next[0] - from[0], next[2] - from[2]];
      const long = Math.hypot(ax, az);
      // The rings lie flat where the tube stands, and upright where it runs along the ground.
      const level = Math.abs(next[1] - from[1]) < long * 0.8;
      for (let i = 0; i <= sides; i++) {
        const a = (i / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        if (level) this.corner(x - (az / long) * c * r, y + s * r, z + (ax / long) * c * r, (-az / long) * c, s, (ax / long) * c);
        else this.corner(x + c * r, y, z + s * r, c, 0.05, s);
      }
      if (last >= 0)
        for (let i = 0; i < sides; i++) {
          this.triangle(last + i, first + i, last + i + 1);
          this.triangle(last + i + 1, first + i, first + i + 1);
        }
      last = first;
    });
    if (!round) return;
    const [x, y, z] = points[points.length - 1];
    const tip = this.corner(x, y + radii[radii.length - 1] * 0.6, z, 0, 1, 0);
    for (let i = 0; i < sides; i++) this.triangle(last + i, tip, last + i + 1);
  }

  /* Palms */

  /** A trunk one metre high and one wide at its foot, that narrows to the share `top`. */
  private trunk(name: string, color: Color, top: number, level: Level): Model {
    return this.model(`${name} trunk ${level}`, () => {
      const pieces = level === 1 ? 6 : level === 2 ? 3 : 1;
      const points: V3[] = [];
      const radii: number[] = [];
      for (let k = 0; k <= pieces; k++) {
        points.push([0, k / pieces, 0]);
        radii.push(top + (1 - top) * (1 - k / pieces) ** 2.2);
      }
      this.use({ color, growth: GROWTH.bark });
      this.tube(points, radii, level === 1 ? 8 : level === 2 ? 5 : 3);
    });
  }

  /** Bends what was written since corner `from` toward the crown: the trunk leans and straightens again. */
  private bend(from: number, high: number, lean: V3): void {
    const { position } = this;
    for (let i = from; i < this.corners; i++) {
      const off = Math.max(0, (position[i * 3 + 1] - STREET_Y) / high) ** 1.6;
      position[i * 3] += lean[0] * off;
      position[i * 3 + 2] += lean[2] * off;
    }
  }

  /**
   * A fan palm. `stout` has a thick trunk and a long beard of dry leaves, the other kind is thin and tall.
   * `lean` is where its crown stands beside its foot, `lit` how strongly a lamp at the foot shines on it.
   */
  fanPalm(x: number, z: number, high: number, stout: boolean, lean: V3, level: Level, lit = 0): void {
    const from = this.corners;
    this.put(this.trunk(stout ? "stout" : "fan", TRUNK, stout ? 0.66 : 0.48, level), x, STREET_Y, z, stout ? 0.52 : 0.3, high, lit);
    this.bend(from, high, lean);
    const crown = this.one(stout ? "stout" : "fan", level, 3, (n) => {
      this.beard(stout ? 2.3 + n * 0.7 : n === 0 ? 0.55 : 1 + n * 0.55, stout ? 0.95 : 0.72, level);
      this.fans((stout ? STOUT : FAN)[n], stout ? 1.12 : 1, level);
    });
    this.put(crown, x + lean[0], STREET_Y + high, z + lean[2], 0.95 + this.rnd() * 0.12, undefined, lit);
  }

  private fans(color: Color, size: number, level: Level): void {
    const { rnd } = this;
    const leaves = level === 1 ? 28 : level === 2 ? 15 : 7;
    for (let i = 0; i < leaves; i++) {
      // Steps of the golden angle spread the fans over a ball, the first ones upright and the last ones hanging.
      const share = (i + 0.5) / leaves;
      const rise = 1.35 - share * 2.05 + (rnd() - 0.5) * 0.25;
      this.use({ color, shade: 0.62 + 0.38 * (1 - share), catches: 0.6 });
      this.fan(i * 2.4 + rnd() * 0.3, rise, (0.75 + rnd() * 0.3) * size, (0.92 + rnd() * 0.2) * size, level, share);
    }
  }

  /** One fan on its stalk: blades that part at their ends and hang a little. */
  private fan(turn: number, rise: number, stalk: number, r: number, level: Level, share: number): void {
    const [c, s, u, o] = [Math.cos(turn), Math.sin(turn), Math.sin(rise), Math.cos(rise)];
    const [dx, dz] = [c * o, s * o];
    const n: V3 = [dx * 0.35 - u * c * 0.55, Math.max(0.2, o) + 0.25, dz * 0.35 - u * s * 0.55];
    // Each fan turns a little about its stalk, so that none is seen edge-on from all sides.
    const twist = (this.rnd() - 0.5) * 1.5;
    const [ct, st] = [Math.cos(twist), Math.sin(twist)];
    const [ox, oy, oz] = [-s * ct - c * u * st, o * st, c * ct - s * u * st];
    const put = (along: number, across: number, sag: number, sway: number): number =>
      this.corner(dx * along + ox * across, u * along + oy * across - sag, dz * along + oz * across, n[0], n[1], n[2], sway * 127);
    if (level === 3) {
      const [l, wide] = [stalk + r, r * 0.95];
      const [a, b, t, e] = [put(0.1, 0, 0, 0.3), put(l * 0.72, wide, 0.12, 0.6), put(l, 0, 0.3 + share * 0.2, 0.8), put(l * 0.72, -wide, 0.12, 0.6)];
      this.triangle(a, b, t);
      this.triangle(a, t, e);
      return;
    }
    if (level === 1) this.triangle(put(0.05, 0.035, 0, 0.2), put(0.05, -0.035, 0, 0.2), put(stalk, 0, 0.02, 0.5));
    const blades = level === 1 ? 7 : 4;
    const spread = 1.62;
    const point = (angle: number, long: number, sway: number): number => put(stalk + Math.cos(angle) * long, Math.sin(angle) * long, ((long * long) / r) * (0.16 + share * 0.3), sway);
    const middle = put(stalk, 0, 0.02, 0.5);
    let last = point(-spread, r * 0.62, 0.7);
    for (let k = 0; k < blades; k++) {
      const [a0, a1] = [-spread + (k / blades) * spread * 2, -spread + ((k + 1) / blades) * spread * 2];
      const next = point(a1, r * 0.62, 0.7);
      const tip = point((a0 + a1) / 2, r * (0.94 + ((k * 7) % 3) * 0.05), 1);
      if (level === 1) this.triangle(middle, last, next);
      this.triangle(level === 1 ? last : middle, tip, next);
      last = next;
    }
  }

  /** Dry leaves that hang around the trunk under the crown. */
  private beard(long: number, wide: number, level: Level): void {
    const { rnd } = this;
    const color = this.pick(DRY);
    if (level === 3) {
      this.use({ color, shade: 0.8 });
      this.tube([[0, -long, 0], [0, -0.1, 0]], [wide * 0.45, wide * 0.8], 4);
      return;
    }
    const rows = level === 1 ? Math.max(2, Math.round(long / 0.75)) : 2;
    const count = level === 1 ? 10 : 6;
    for (let j = 0; j < rows; j++) {
      const from = 0.1 - (j / rows) * long * 0.72;
      for (let i = 0; i < count; i++) {
        const a = ((i + (j % 2) * 0.5 + rnd() * 0.3) / count) * Math.PI * 2;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const hang = (long / rows) * (1.25 + rnd() * 0.5);
        const out = wide * (0.62 + rnd() * 0.3) * (1 - j / (rows * 1.9));
        const half = (wide * 2.6) / count;
        this.use({ color, sway: 0.18, shade: 0.68 + rnd() * 0.32 });
        const p = (r: number, h: number, w: number): number => this.corner(c * r - s * w, h, s * r + c * w, c, 0.35, s);
        const [t0, t1] = [p(0.12, from, half * 0.5), p(0.12, from, -half * 0.5)];
        const [b0, b1] = [p(out, from - hang * 0.7, -half), p(out, from - hang * 0.7, half)];
        const tip = p(out * 0.85, from - hang, (rnd() - 0.5) * half);
        this.triangle(t0, t1, b0);
        this.triangle(t0, b0, b1);
        this.triangle(b1, b0, tip);
      }
    }
  }

  /** A date palm: a rough trunk and long feathers that arch over. */
  datePalm(x: number, z: number, high: number, lean: V3, level: Level, lit = 0): void {
    const from = this.corners;
    this.put(this.trunk("date", DATE_TRUNK, 0.72, level), x, STREET_Y, z, 0.42, high, lit);
    this.bend(from, high, lean);
    const crown = this.one("date", level, 3, (n) => {
      const feathers = level === 1 ? 32 : level === 2 ? 18 : 10;
      for (let i = 0; i < feathers; i++) {
        const share = (i + 0.5) / feathers;
        this.use({ color: FEATHER[n], shade: 0.6 + 0.4 * (1 - share), catches: 0.55 });
        this.feather(i * 2.4, 1.3 - share * 1.75, 2.7 + this.rnd() * 0.6, level);
      }
    });
    this.put(crown, x + lean[0], STREET_Y + high, z + lean[2], 0.92 + this.rnd() * 0.16, undefined, lit);
  }

  private feather(turn: number, rise: number, long: number, level: Level): void {
    const [c, s, u, o] = [Math.cos(turn), Math.sin(turn), Math.sin(rise), Math.cos(rise)];
    const fall = 0.42 + o * 0.28;
    const wideAt = (t: number): number => (level === 3 ? 0.42 : 0.5) * Math.sin(Math.min(1, t * 1.15 + 0.16) * Math.PI) ** 0.6 + 0.04;
    const steps = level === 1 ? 8 : level === 2 ? 4 : 2;
    /** A corner at the share `t` of the stem, `w` beside it, a little ahead and under it. */
    const put = (t: number, w: number, ahead = 0, sink = 0): number => {
      const along = long * t * o + ahead;
      return this.corner(c * along - s * w, long * (t * u - t * t * fall) - sink, s * along + c * w, c * 0.35, 0.9, s * 0.35, (0.15 + t * 0.85) * 127);
    };
    for (let k = 0; k < steps; k++) {
      const [t0, t1] = [0.1 + (k / steps) * 0.9, 0.1 + ((k + 1) / steps) * 0.9];
      const tm = (t0 + t1) / 2;
      const [a, b] = [put(t0, 0), put(t1, 0)];
      const middle = level === 1 ? put(tm, 0) : 0;
      for (const side of [1, -1]) {
        if (level === 1) {
          // Two leaflets on each side of a step, with air between them.
          this.triangle(a, middle, put(t0, side * wideAt(t0), 0.3, 0.13));
          this.triangle(middle, b, put(tm, side * wideAt(tm), 0.3, 0.13));
        } else {
          const [e0, e1] = [put(t0, side * wideAt(t0), 0.12, 0.1), put(t1, side * wideAt(t1) * (k === steps - 1 ? 0.1 : 1), 0.12, 0.1)];
          this.triangle(a, b, e1);
          this.triangle(a, e1, e0);
        }
      }
    }
  }

  /* Trees and small plants */

  /** A few limbs, and a thin cloud of leaves that shows the sky through it. */
  tree(x: number, z: number, high: number, kind: TreeKind, level: Level, lit = 0): void {
    const model = this.one(kind, level, level === 1 ? 3 : 2, (n) => this.drawTree(kind, n, level));
    this.put(model, x, STREET_Y, z, high * (0.92 + this.rnd() * 0.16), high, lit);
  }

  /** A tree one metre high. */
  private drawTree(kind: TreeKind, variant: number, level: Level): void {
    const { rnd } = this;
    const { leaves, cut, bark, wide, flat, foot } = TREES[kind];
    const color = leaves[variant % leaves.length];
    const [middle, half] = [1 - flat / 2, flat / 2];
    this.use({ color: bark, growth: GROWTH.stone });
    const forks = level === 1 ? 4 : level === 2 ? 3 : 1;
    const turn = rnd() * 6;
    for (let k = 0; k < forks; k++) {
      const a = turn + (k / forks) * Math.PI * 2 + rnd() * 0.5;
      const out = level === 3 ? 0 : wide * (0.45 + rnd() * 0.2);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      this.tube([[c * 0.01, 0, s * 0.01], [c * out * 0.35, foot, s * out * 0.35], [c * out, middle + half * 0.25, s * out]], [0.02, 0.0145, 0.0056], level === 1 ? 5 : 3);
    }
    const count = level === 1 ? 190 : level === 2 ? 52 : 14;
    const size = (level === 1 ? 0.08 : level === 2 ? 0.138 : 0.29) * (0.75 + wide * 0.5);
    for (let i = 0; i < count; i++) {
      // Points spread evenly over a ball, pushed toward its skin, on lumps.
      const up = 1 - (2 * (i + 0.5)) / count;
      const a = i * 2.39996 + rnd() * 0.5;
      const ring = Math.sqrt(1 - up * up);
      const lump = 0.82 + 0.22 * Math.sin(a * 3 + turn) * ring + (rnd() - 0.5) * 0.22;
      const deep = (level === 3 ? 0.62 : 0.55 + 0.45 * Math.sqrt(rnd())) * lump;
      const [c, s] = [Math.cos(a) * ring, Math.sin(a) * ring];
      this.use({ color, sway: 0.35, shade: 0.5 + 0.5 * Math.min(1, 0.55 + up * 0.45) * (0.4 + deep * 0.7), catches: 0.7 });
      // The lower side is flat: goats and gardeners cut it at one height.
      this.clump(c * wide * deep, middle + (up < 0 ? up * 0.55 : up) * half * deep, s * wide * deep, c, up * 0.9 + 0.25, s, size * (0.75 + rnd() * 0.5), cut);
    }
  }

  /** A tuft of leaves: a square that is tilted at random. The material cuts it into leaves. */
  private clump(x: number, y: number, z: number, nx: number, ny: number, nz: number, size: number, cut: number): void {
    const { rnd } = this;
    this.cut = cut;
    const [a, tilt] = [rnd() * 6.283, (rnd() - 0.5) * 1.5];
    const [c, s, ct, st] = [Math.cos(a), Math.sin(a), Math.cos(tilt), Math.sin(tilt)];
    const p = (u: number, v: number): number =>
      this.corner(x + (c * u - s * v * ct) * size, y + (v * st + (u * v > 0 ? -0.2 : 0.05)) * size, z + (s * u + c * v * ct) * size, nx, ny, nz, this.sway, u * 0.5 + 0.5, v * 0.5 + 0.5);
    const [e, f, g, h] = [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)];
    this.triangle(e, f, h);
    this.triangle(f, g, h);
  }

  cypress(x: number, z: number, high: number, level: Level): void {
    const model = this.one("cypress", level, 2, () => {
      const { rnd } = this;
      const [rows, around] = level === 1 ? [11, 9] : level === 2 ? [5, 6] : [2, 4];
      const points: V3[] = [];
      const radii: number[] = [];
      for (let k = 0; k <= rows; k++) {
        const t = k / rows;
        points.push([(rnd() - 0.5) * 0.08, t, (rnd() - 0.5) * 0.08]);
        radii.push(0.68 * Math.sin(Math.min(1, t * 0.8 + 0.2) * Math.PI) ** 0.75 * (0.9 + rnd() * 0.2) + 0.03);
      }
      this.use({ color: CYPRESS, sway: 0.12, shade: 0.9 });
      const from = this.corners;
      this.tube(points, radii, around, true);
      // Branches stand out here and there; the last corner of a ring lies on its first.
      for (let k = 0; k <= rows; k++)
        for (let i = 0; i <= around; i++) {
          const o = from + k * (around + 1) + i;
          const first = o - i;
          const [r, up] = i === around ? [0, 0] : [0.78 + rnd() * 0.42, (rnd() - 0.4) * 0.09];
          const { position, mark } = this;
          if (i === around) {
            position.copyWithin(o * 3, first * 3, first * 3 + 3);
            mark[o * 4 + 2] = mark[first * 4 + 2];
            continue;
          }
          position[o * 3] *= r;
          position[o * 3 + 1] += k > 0 ? up : 0;
          position[o * 3 + 2] *= r;
          mark[o * 4 + 2] = byte(0.45 + (r - 0.78) * 1.3);
        }
      if (level !== 1) return;
      // Near by, tufts of leaves break up the skin.
      const count = 150;
      for (let i = 0; i < count; i++) {
        const t = 0.03 + (0.92 * (i + 0.5)) / count;
        const a = i * 2.39996;
        const r = 0.6 * Math.sin(Math.min(1, t * 0.8 + 0.2) * Math.PI) ** 0.75 * (0.9 + rnd() * 0.2);
        const [c, s] = [Math.cos(a), Math.sin(a)];
        this.use({ color: CYPRESS, sway: 0.12, shade: 0.55 + rnd() * 0.45 });
        const first = this.corners;
        this.clump(c * r, 0, s * r, c, 0.3, s, 0.24, CUT.feather);
        // The model is one metre high and is drawn out to its full height, so its tufts are flat here.
        for (let k = first; k < this.corners; k++) this.position[k * 3 + 1] = t + this.position[k * 3 + 1] * 0.22;
      }
    });
    this.put(model, x, STREET_Y + 0.1, z, 1, high);
  }

  /** A round desert shrub, some of them in bloom. */
  shrub(x: number, z: number, r: number, level: Level): void {
    const model = this.one("shrub", level, level === 1 ? 5 : 3, (k) => {
      const { rnd } = this;
      const color = SHRUBS[k % SHRUBS.length];
      const bloom = k % 2 ? BLOOMS[k % BLOOMS.length] : color;
      const count = level === 1 ? 18 : 7;
      for (let i = 0; i < count; i++) {
        const up = 1 - (i + 0.5) / count;
        const a = i * 2.4 + rnd();
        const ring = Math.sqrt(1 - up * up);
        const [c, s] = [Math.cos(a) * ring, Math.sin(a) * ring];
        this.use({ color: rnd() < 0.3 ? bloom : color, sway: 0.1, shade: 0.6 + up * 0.4 });
        this.clump(c * 0.72, 0.15 + up * 1.15, s * 0.72, c, up + 0.2, s, level === 1 ? 0.52 : 0.8, CUT.broad);
      }
    });
    this.put(model, x, STREET_Y, z, r);
  }

  /** A ball of flowers and leaves, `y` metres over the street. A row of them climbs a wall. */
  bloom(x: number, y: number, z: number, r: number, level: Level): void {
    const model = this.one("bloom", level, 3, (k) => {
      const { rnd } = this;
      const count = level === 1 ? 20 : 8;
      for (let i = 0; i < count; i++) {
        const up = 1 - (2 * (i + 0.5)) / count;
        const a = i * 2.4 + rnd();
        const ring = Math.sqrt(1 - up * up);
        const [c, s] = [Math.cos(a) * ring, Math.sin(a) * ring];
        this.use({ color: rnd() < 0.3 ? CLIMBER[0] : CLIMBER[1 + ((k + (i % 3 ? 0 : 1)) % 3)], sway: 0.08, shade: 0.72 + up * 0.28 });
        this.clump(c * 0.7, up * 0.7, s * 0.7, c, up + 0.25, s, level === 1 ? 0.5 : 0.78, CUT.broad);
      }
    });
    this.put(model, x, STREET_Y + y, z, r);
  }

  /** A rosette of thick pointed leaves. */
  agave(x: number, z: number, r: number, level: Level): void {
    const model = this.one("agave", level, 3, (k) => {
      const count = level === 1 ? 16 : 7;
      for (let i = 0; i < count; i++) {
        const share = i / count;
        const [c, s] = [Math.cos(i * 2.4), Math.sin(i * 2.4)];
        const [u, o] = [Math.sin(0.25 + share * 1.1), Math.cos(0.25 + share * 1.1)];
        const long = 1 - share * 0.3;
        this.use({ color: AGAVE[k], shade: 0.72 + share * 0.28 });
        const p = (t: number, w: number, up: number): number => this.corner(c * o * long * t - s * w, 0.06 + u * long * t + up, s * o * long * t + c * w, -c * u, o, -s * u);
        const [foot, l, tip, d] = [p(0, 0, 0), p(0.42, 0.13, 0.03), p(1, 0, 0), p(0.42, -0.13, 0.03)];
        this.triangle(foot, l, tip);
        this.triangle(foot, tip, d);
      }
    });
    this.put(model, x, STREET_Y, z, r);
  }

  barrel(x: number, z: number, r: number): void {
    const model = this.model("barrel", () => {
      this.use({ color: BARREL, growth: GROWTH.ribs });
      this.tube([[0, 0, 0], [0, 0.7, 0], [0, 1.35, 0]], [0.8, 1, 0.62], 8, true);
    });
    this.put(model, x, STREET_Y, z, r);
  }

  /** A column with one to three arms. */
  column(x: number, z: number, high: number, level: Level): void {
    const model = this.one("column", level, 3, (arms) => {
      const { rnd } = this;
      const [r, sides] = [0.075, level === 1 ? 8 : 5];
      this.use({ color: CACTUS[arms % 2], growth: GROWTH.ribs });
      this.tube([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], [r * 0.85, r, r * 0.8], sides, true);
      for (let k = 0; k < arms; k++) {
        const [c, s] = [Math.cos(k * 2.6), Math.sin(k * 2.6)];
        const [from, reach, up] = [0.36 + rnd() * 0.2, 0.17 + rnd() * 0.06, 0.22 + rnd() * 0.16];
        this.tube([[c * r * 0.5, from, s * r * 0.5], [c * reach * 0.85, from + 0.02, s * reach * 0.85], [c * reach, from + 0.1, s * reach], [c * reach, from + 0.1 + up, s * reach]], [r * 0.6, r * 0.68, r * 0.7, r * 0.6], sides - 2, true);
      }
    });
    this.put(model, x, STREET_Y, z, high);
  }

  rock(x: number, z: number, r: number): void {
    const model = this.one("rock", 1, 4, (k) => {
      const { rnd } = this;
      this.use({ color: ROCK[k], growth: GROWTH.stone });
      const off = (): number => (rnd() - 0.5) * 0.3;
      const high = 0.65 + rnd() * 0.4;
      this.tube([[0, 0, 0], [off(), high * 0.6, off()], [off(), high, off()]], [1, 0.88, 0.42], 6, true);
    });
    this.put(model, x, STREET_Y - 0.05, z, r);
  }

  get triangles(): number {
    return this.indices / 3;
  }

  geometry(): BufferGeometry {
    const { corners } = this;
    const g = new BufferGeometry();
    g.setAttribute("position", new BufferAttribute(this.position.subarray(0, corners * 3), 3));
    g.setAttribute("normal", new BufferAttribute(this.normal.subarray(0, corners * 4), 4, true));
    g.setAttribute("tone", new BufferAttribute(this.tone.subarray(0, corners * 4), 4, true));
    g.setAttribute("mark", new BufferAttribute(this.mark.subarray(0, corners * 4), 4, true));
    g.setAttribute("leaf", new BufferAttribute(this.leaf.subarray(0, corners * 4), 4, true));
    g.setIndex(new BufferAttribute(this.index.subarray(0, this.indices), 1));
    // As in quarter-writer.ts.
    g.boundingSphere = new Sphere(new Vector3(0, STREET_Y + 8, 14), 660);
    return g;
  }
}
