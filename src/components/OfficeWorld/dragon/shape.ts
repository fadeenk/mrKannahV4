import { BufferGeometry, Float32BufferAttribute, Vector3 } from "three";
import { BODY_LENGTH, SPINE_POINTS, SPINE_STEP } from "./flight.ts";

/**
 * The dragon at rest, stretched out straight: X is its side, Y is up, and Z counts metres back from the snout. The
 * graphics card bends it along the spine. It is an invented animal: a long body without legs, fans of rays like a
 * sea creature's, a crest of swept horns, and seven warm lights under the skin.
 */

/**
 * What a point of the solid part belongs to. The shader reads it. The inside of the mouth is head too: there the
 * fourth number of `skin` goes below 0, so that the line of the lips is smooth.
 */
export const SKIN = { body: 0, head: 1, horn: 2, eye: 3, tongue: 4, tooth: 5 } as const;
/** What a point of the trailing light belongs to. */
export const LIGHT = { strand: 0, crest: 1, fan: 2 } as const;

/** Where the seven lights sit, metres behind the snout. */
export const HEARTS: readonly number[] = Array.from({ length: 7 }, (_, i) => 21 + i * 11.6);

type Point = readonly [number, number, number];

/** Small repeatable generator, so the dragon is the same on every visit. */
function random(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number): number => Math.min(1, Math.max(0, v));
const smooth = (v: number): number => clamp(v) ** 2 * (3 - 2 * clamp(v));
const pow = (v: number, e: number): number => Math.sign(v) * Math.abs(v) ** e;

/** Reads a row of a table whose first column rises, with a smooth curve through the rows. */
function row(table: readonly (readonly number[])[], at: number): number[] {
  let i = 0;
  while (i < table.length - 2 && table[i + 1][0] < at) i++;
  const [p0, p1, p2, p3] = [table[Math.max(0, i - 1)], table[i], table[i + 1], table[Math.min(table.length - 1, i + 2)]];
  const t = clamp((at - p1[0]) / (p2[0] - p1[0]));
  return p1.map(
    (_, k) =>
      0.5 *
      (2 * p1[k] +
        (p2[k] - p0[k]) * t +
        (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
        (3 * p1[k] - p0[k] - 3 * p2[k] + p3[k]) * t * t * t),
  );
}

/** Metres back, half width, half height of the body. */
const GIRTH = [
  [0, 1.4, 1.5],
  [9, 1.55, 1.6],
  [16, 1.5, 1.7],
  [28, 2.35, 2.65],
  [44, 2.4, 2.6],
  [62, 1.95, 2.1],
  [82, 1.2, 1.3],
  [100, 0.5, 0.55],
  [BODY_LENGTH, 0.04, 0.04],
] as const;

const girth = (z: number): [number, number] => {
  const [, w, h] = row(GIRTH, z);
  return [Math.max(0.03, w), Math.max(0.03, h)];
};

class Solid {
  readonly position: number[] = [];
  readonly normal: number[] = [];
  readonly skin: number[] = [];
  readonly index: number[] = [];

  /** A closed skin of rings. `at(r, c)` gives a point, `skin` what it is; c runs once around. */
  rings(
    rows: number,
    columns: number,
    at: (r: number, c: number) => Point,
    skin: (r: number, c: number, normal: Vector3) => readonly [number, number, number, number],
  ): void {
    const base = this.position.length / 3;
    const [along, around, normal, middle, p] = Array.from({ length: 5 }, () => new Vector3());
    const point = (r: number, c: number, out: Vector3): Vector3 => out.set(...at(r, ((c % columns) + columns) % columns));
    let flip = 0;
    for (let r = 0; r <= rows; r++) {
      middle.set(0, 0, 0);
      for (let c = 0; c < columns; c++) middle.add(point(r, c, p));
      middle.divideScalar(columns);
      for (let c = 0; c <= columns; c++) {
        point(Math.min(rows, r + 1), c, along).sub(point(Math.max(0, r - 1), c, p));
        point(r, c + 1, around).sub(point(r, c - 1, p));
        normal.crossVectors(around, along).normalize();
        point(r, c, p);
        if (flip === 0 && r > 0) flip = normal.dot(middle.clone().sub(p)) > 0 ? -1 : 1;
        this.position.push(p.x, p.y, p.z);
        normal.multiplyScalar(flip || 1);
        this.normal.push(normal.x, normal.y, normal.z);
        this.skin.push(...skin(r, c, normal));
      }
    }
    // The first ring was written before the winding was known.
    if (flip < 0) for (let i = base * 3; i < (base + columns + 1) * 3; i++) this.normal[i] *= -1;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        const i = base + r * (columns + 1) + c;
        const j = i + columns + 1;
        if (flip > 0) this.index.push(i, i + 1, j, i + 1, j + 1, j);
        else this.index.push(i, j, i + 1, i + 1, j, j + 1);
      }
  }

  /** A round spike or ridge along points, with a radius at each. */
  horn(points: readonly Point[], radii: readonly number[], kind: number, jaw = 0, bright = 1, rows = 14, columns = 8): void {
    const path = points.map((p, i) => [i, ...p, radii[i]]);
    const last = points.length - 1;
    const [here, next, side, up, tangent] = Array.from({ length: 5 }, () => new Vector3());
    this.rings(
      rows,
      columns,
      (r, c) => {
        const t = (r / rows) * last;
        const [, x, y, z, radius] = row(path, t);
        const [, nx, ny, nz] = row(path, Math.min(last, t + 0.05));
        const [, bx, by, bz] = row(path, Math.max(0, t - 0.05));
        here.set(x, y, z);
        tangent.copy(next.set(nx, ny, nz)).sub(side.set(bx, by, bz)).normalize();
        side.crossVectors(tangent, up.set(0.3, 1, 0.1)).normalize();
        up.crossVectors(side, tangent);
        const a = (c / columns) * Math.PI * 2;
        here.addScaledVector(side, Math.cos(a) * Math.max(0.004, radius)).addScaledVector(up, Math.sin(a) * Math.max(0.004, radius));
        return [here.x, here.y, here.z];
      },
      (r) => [kind, r / rows, jaw, bright],
    );
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new Float32BufferAttribute(this.normal, 3));
    g.setAttribute("skin", new Float32BufferAttribute(this.skin, 4));
    g.setIndex(this.index);
    return g;
  }
}

/** Metres back, half width, top, bottom: the skull with the upper jaw. */
const SKULL = [
  [0, 0.2, 0.42, 0.1],
  [0.35, 0.5, 0.74, 0.0],
  [1.1, 0.76, 1.14, -0.05],
  [2.1, 0.7, 0.92, -0.03],
  [3.5, 0.84, 1.08, -0.06],
  [4.8, 1.22, 1.66, -0.12],
  [6, 1.72, 2.34, -0.34],
  [7.3, 1.98, 2.5, -0.8],
  [8.7, 1.84, 2.26, -1.36],
  [10.2, 1.62, 1.92, -1.62],
  [12.2, 1.48, 1.62, -1.58],
] as const;

const LOWER_JAW = [
  [0.75, 0.14, -0.3, -0.48],
  [1.05, 0.4, -0.2, -0.68],
  [1.9, 0.55, -0.17, -0.82],
  [3.4, 0.7, -0.2, -0.92],
  [5, 1.08, -0.34, -1.2],
  [6.6, 1.42, -0.6, -1.62],
  [8.2, 1.46, -0.9, -1.85],
] as const;

/** Where the lower jaw turns: height and metres back. */
export const JAW_HINGE = [-0.75, 7.6] as const;

function buildHead(s: Solid): void {
  const loft = (
    table: readonly (readonly number[])[],
    rows: number,
    jaw: number,
    roof: number,
    belly: number,
  ): void => {
    const columns = 28;
    const [first, last] = [table[0][0], table[table.length - 1][0]];
    // More rings toward the snout, where the shape changes fast.
    const zAt = (r: number): number => lerp(first, last, (r / rows) ** 1.35);
    s.rings(
      rows,
      columns,
      (r, c) => {
        const z = zAt(r);
        const [, w, top, bottom] = row(table, z);
        const a = (c / columns) * Math.PI * 2;
        const middle = lerp(bottom, top, belly);
        const [x, y] = [Math.sin(a), Math.cos(a)];
        const shut = r === 0 ? 0.02 : 1;
        return [pow(x, 0.86) * w * shut, middle + (y > 0 ? pow(y, 1.12) * (top - middle) : pow(y, 0.62) * (middle - bottom)) * shut, z];
      },
      (r, c, n) => {
        const inside = Math.min((roof * n.y - 0.7) * 5, (7.5 - zAt(r)) * 2);
        return [SKIN.head, c / columns, jaw, Math.max(-1, Math.min(1, -inside))];
      },
    );
  };
  loft(SKULL, 40, 0, -1, 0.34);
  loft(LOWER_JAW, 26, 1, 1, 0.62);
  s.horn(
    [[0, -0.95, 7], [0, -0.42, 5.6], [0, -0.16, 4.1], [0, -0.06, 2.9], [0, 0.2, 1.9]],
    [0.62, 0.56, 0.44, 0.28, 0.02], SKIN.tongue, 1, 1, 18, 10,
  );

  for (const m of [-1, 1]) {
    // Eyes under a brow that runs on into the crest.
    const [ex, ey, ez] = [m * 1.27, 1.33, 5.3];
    const tilt = 0.42;
    s.rings(
      8,
      14,
      (r, c) => {
        const [a, b] = [(r / 8) * Math.PI, (c / 14) * Math.PI * 2];
        const long = -Math.cos(a) * 0.74;
        const tall = Math.sin(a) * Math.cos(b) * 0.27 * (1 - 0.35 * (long / 0.74) ** 2);
        const out = Math.sin(a) * Math.sin(b) * 0.24;
        return [ex + out * m + m * long * 0.16, ey + tall * Math.cos(tilt) + long * Math.sin(tilt), ez + long * Math.cos(tilt) - tall * Math.sin(tilt)];
      },
      (r) => [SKIN.eye, r / 8, 0, 1],
    );
    s.horn([[m * 0.62, 1.12, 3.1], [m * 1.12, 1.6, 4.4], [m * 1.66, 2.22, 6], [m * 2.0, 2.62, 7.6], [m * 2.1, 2.9, 8.8]], [0.03, 0.15, 0.21, 0.17, 0.01], SKIN.horn, 0, 0.9, 20);
    // The crest: three horns a side, swept back like the rays of a comet, the last curl turned up.
    s.horn(
      [[m * 1.05, 2.1, 6.9], [m * 1.75, 3.6, 8.2], [m * 2.5, 4.7, 10.8], [m * 2.75, 5.3, 14], [m * 2.35, 6.5, 17.2]],
      [0.42, 0.31, 0.21, 0.12, 0.01], SKIN.horn, 0, 1, 34, 10,
    );
    s.horn(
      [[m * 1.72, 1.5, 7.6], [m * 2.9, 2.2, 9], [m * 3.75, 2.7, 11.4], [m * 3.9, 3.5, 14]],
      [0.3, 0.21, 0.12, 0.01], SKIN.horn, 0, 0.9, 24, 8,
    );
    s.horn(
      [[m * 1.7, 0.1, 8.1], [m * 2.7, 0.2, 9.4], [m * 3.3, 0.25, 11.2], [m * 3.35, 0.7, 13]],
      [0.24, 0.16, 0.09, 0.01], SKIN.horn, 0, 0.8, 18, 7,
    );
    // Jaw spur.
    s.horn([[m * 1.2, -1.15, 6.6], [m * 1.85, -1.8, 7.9], [m * 2.05, -2.0, 9.6]], [0.28, 0.17, 0.02], SKIN.horn, 1, 0.7, 10, 7);
    // Nostrils flare over the snout.
    s.horn([[m * 0.42, 1.0, 0.72], [m * 0.72, 1.26, 1.15], [m * 0.66, 1.2, 1.8]], [0.07, 0.17, 0.04], SKIN.horn, 0, 0.8, 8, 7);

    for (const [z, long] of [[0.85, 0.74], [1.7, 0.3], [2.45, 0.4], [3.2, 0.34], [3.95, 0.3], [4.7, 0.25]]) {
      const [, w, , bottom] = row(SKULL, z);
      s.horn([[m * w * 0.84, bottom + 0.16, z], [m * w * 0.86, bottom - long * 0.55, z + 0.04], [m * w * 0.8, bottom - long, z + long * 0.28]],
        [0.11, 0.07, 0.008], SKIN.tooth, 0, 1, 5, 6);
    }
    for (const [z, long] of [[1.3, 0.56], [2.1, 0.26], [2.85, 0.32], [3.6, 0.27], [4.35, 0.22]]) {
      const [, w, top] = row(LOWER_JAW, z);
      s.horn([[m * w * 0.8, top - 0.16, z], [m * w * 0.84, top + long * 0.55, z + 0.03], [m * w * 0.8, top + long, z + long * 0.25]],
        [0.1, 0.065, 0.008], SKIN.tooth, 1, 1, 5, 6);
    }
  }
}

export function solidGeometry(): BufferGeometry {
  const s = new Solid();
  const columns = 24;
  const from = 9.4;
  const rows = 168;
  s.rings(
    rows,
    columns,
    (r, c) => {
      const z = lerp(from, BODY_LENGTH, r / rows);
      const [w, h] = girth(z);
      const a = (c / columns) * Math.PI * 2;
      const [x, y] = [Math.sin(a), Math.cos(a)];
      // A keel along the back, a flat belly.
      return [pow(x, 0.94) * w, (y > 0 ? pow(y, 1.18) : pow(y, 0.82) * 0.86) * h, z];
    },
    (_, c) => [SKIN.body, c / columns, 0, 1],
  );
  buildHead(s);
  return s.geometry();
}

class Lights {
  readonly position: number[] = [];
  readonly ahead: number[] = [];
  readonly motion: number[] = [];
  readonly tone: number[] = [];
  readonly index: number[] = [];

  private quads(base: number, rows: number, columns: number): void {
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns; c++) {
        const i = base + r * (columns + 1) + c;
        const j = i + columns + 1;
        this.index.push(i, i + 1, j, i + 1, j + 1, j);
      }
  }

  /** A thread that always turns its flat side to the eye. `sway` is how far its end swings, metres; `crowd` above 1 puts more of its points near the root, where it bends most. */
  strand(
    at: (q: number) => Point,
    width: (q: number) => number,
    { sway, phase, hue, bright, rows = 34, crowd = 1.45 }: { sway: number; phase: number; hue: number; bright: number; rows?: number; crowd?: number },
  ): void {
    const base = this.position.length / 3;
    for (let r = 0; r <= rows; r++) {
      const q = (r / rows) ** crowd;
      const here = at(q);
      const next = r < rows ? at(q + 0.01) : at(q - 0.01).map((v, k) => 2 * here[k] - v);
      for (const v of [-1, 1]) {
        this.position.push(...here);
        this.ahead.push(next[0], next[1], next[2], v * width(q));
        this.motion.push(q, v, sway, phase);
        this.tone.push(LIGHT.strand, hue, bright, 0);
      }
    }
    this.quads(base, rows, 1);
  }

  /** A fin: `at(q, v)` with q outward from the body and v along its root, both 0 to 1. */
  fin(
    kind: number,
    outward: number,
    along: number,
    at: (q: number, v: number) => Point,
    { rays, flap, phase, hue, bright }: { rays: number; flap: number; phase: number; hue: number; bright: number },
  ): void {
    const base = this.position.length / 3;
    for (let r = 0; r <= outward; r++)
      for (let c = 0; c <= along; c++) {
        const [q, v] = [r / outward, c / along];
        this.position.push(...at(q, v));
        this.ahead.push(0, 0, 0, 0);
        this.motion.push(q, v * rays, flap, phase);
        this.tone.push(kind, hue, bright, flap);
      }
    this.quads(base, outward, along);
  }

  geometry(): BufferGeometry {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(this.position, 3));
    g.setAttribute("ahead", new Float32BufferAttribute(this.ahead, 4));
    g.setAttribute("motion", new Float32BufferAttribute(this.motion, 4));
    g.setAttribute("tone", new Float32BufferAttribute(this.tone, 4));
    g.setIndex(this.index);
    return g;
  }
}

/** The mane, the whiskers, the fins, the threads along the flanks and the plume of the tail. */
export function lightGeometry(): BufferGeometry {
  const s = new Lights();
  const rnd = random(7);
  const far = (SPINE_POINTS - 3) * SPINE_STEP;

  // Mane: broad soft locks under fine bright threads, rooted behind the crest and thickest on top.
  for (let i = 0; i < 74; i++) {
    const broad = i < 24;
    const a = (rnd() * 2 - 1) ** 3 * 0.9 + (rnd() * 2 - 1) * 1.35;
    const root = 8.4 + rnd() * 8.5;
    const long = (broad ? 13 : 17) + rnd() * 12;
    const flare = 1.6 + rnd() * 3.6 * (0.55 + 0.45 * Math.cos(a));
    const lift = 0.8 + rnd() * 2.2;
    s.strand(
      (q) => {
        const z = root + long * q;
        const [w, h] = girth(z);
        const out = flare * Math.sin(Math.min(1, q * 1.5) * Math.PI * 0.5) * (1 - 0.35 * q);
        return [Math.sin(a) * (w * 0.92 + out), Math.cos(a) * (h * 0.92 + out) + lift * Math.sin(q * Math.PI * 0.8), z];
      },
      (q) => (broad ? 0.62 : 0.085) * (1 - q) ** 0.7 * (0.35 + 0.65 * smooth(q * 6)),
      { sway: 0.7 + rnd() * 1.3, phase: rnd() * 6.28, hue: 0.02 + rnd() * 0.24, bright: broad ? 0.34 : 1.25 },
    );
  }

  for (const m of [-1, 1]) {
    // Whiskers.
    for (const [x, y, z, wide, drop, long, bright] of [
      [0.55, 0.85, 1.2, 5.2, 0.4, 34, 2.1],
      [0.6, 0.4, 2, 3.4, -2.2, 22, 1.4],
    ])
      s.strand(
        (q) => {
          const out = Math.sin(Math.min(1, q * 2.6) * Math.PI * 0.5);
          return [m * (x + wide * out * (1 - q * 0.25)), y + 1.6 * Math.sin(Math.min(1, q * 3) * Math.PI) ** 2 + drop * out, z + long * q ** 1.25];
        },
        (q) => 0.075 * (1 - q) ** 0.6 * (0.2 + 0.8 * smooth(q * 14)) + 0.006,
        { sway: 1.9, phase: m * 0.6 + y, hue: 0, bright, rows: 64 },
      );
    // Beard, moving with the head and not with the jaw.
    for (let i = 0; i < 4; i++) {
      const long = 7 + rnd() * 7;
      const z0 = 5.6 + i * 0.8;
      s.strand(
        (q) => [m * (0.7 + 0.15 * i + 0.9 * q), -1.5 - 2.6 * Math.sin(q * 1.9), z0 + long * q],
        (q) => 0.075 * (1 - q) ** 0.8 * (0.2 + 0.8 * smooth(q * 8)),
        { sway: 0.8, phase: rnd() * 6, hue: 0.08, bright: 0.9, rows: 16 },
      );
    }

    // Fans of rays: a frill behind the jaw, the great pair at the chest, a smaller pair far back.
    for (const [root, base, long, up, rays, bright] of [
      [10.2, 2.4, 6.4, 0.55, 5, 0.8],
      [26, 6.5, 19, 0.5, 9, 1],
      [66, 4.6, 11.5, 0.4, 7, 0.9],
    ])
      s.fin(
        LIGHT.fan,
        12,
        rays * 4,
        (q, v) => {
          const z0 = root + base * v;
          const [w] = girth(z0);
          const sweep = lerp(-0.12, 1.12, v);
          // The rays reach past the skin between them.
          const ray = 0.5 + 0.5 * Math.cos(v * rays * Math.PI * 2);
          const reach = long * (1 - 0.42 * v) * (0.8 + 0.2 * ray) * q;
          const curl = q * q * long * 0.3;
          return [
            m * (w * 0.8 + Math.cos(sweep) * reach),
            0.35 + up * reach * (1 - 0.55 * v) - curl * 0.42,
            z0 + Math.sin(sweep) * reach + curl * 0.8,
          ];
        },
        { rays, flap: 1, phase: root * 0.12, hue: (root / BODY_LENGTH) * 0.9 + 0.05, bright },
      );
  }

  // The crest along the back: flames that lean backwards.
  s.fin(
    LIGHT.crest,
    5,
    190,
    (q, v) => {
      const z = lerp(13, 103, v);
      const [, h] = girth(z);
      const flame = 0.62 + 0.38 * (0.5 + 0.5 * Math.cos(v * 26 * Math.PI * 2)) ** 1.5;
      const tall = (1.1 + 2.5 * Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.85)) * flame * smooth(v * 9);
      return [0, h * 0.93 + tall * q, z + tall * q * 1.05];
    },
    { rays: 26, flap: 0.5, phase: 0, hue: 0.12, bright: 0.85 },
  );

  // Threads that run along the flanks.
  for (let i = 0; i < 9; i++) {
    const a0 = (i / 9) * Math.PI * 2 + 0.35;
    const wind = (rnd() - 0.5) * 2.4;
    const off = 0.18 + rnd() * 0.35;
    s.strand(
      (q) => {
        const z = lerp(14, 108, q);
        const [w, h] = girth(z);
        const a = a0 + wind * q + 0.25 * Math.sin(q * 21 + i);
        return [Math.sin(a) * (w + off), Math.cos(a) * (h * 0.96 + off), z];
      },
      (q) => 0.055 * smooth(q * 8) * smooth((1 - q) * 5) + 0.004,
      { sway: 0.12, phase: i, hue: 0.1, bright: 1.1, rows: 110, crowd: 1 },
    );
  }

  // The plume.
  for (let i = 0; i < 26; i++) {
    const broad = i % 3 === 0;
    const a = (i / 26) * Math.PI * 2 + rnd() * 0.4;
    const root = 92 + rnd() * 18;
    const long = Math.min(far - root, 20 + rnd() * 16);
    const flare = 1.6 + rnd() * 3.8;
    s.strand(
      (q) => {
        const [w] = girth(Math.min(BODY_LENGTH, root + long * q));
        const out = w * 0.8 + flare * Math.sin(q * Math.PI * 0.75);
        return [Math.sin(a) * out, Math.cos(a) * out * 1.15, root + long * q];
      },
      (q) => (broad ? 0.6 : 0.09) * (1 - q) ** 0.7 * (0.3 + 0.7 * smooth(q * 5)),
      { sway: 1.1 + rnd(), phase: rnd() * 6.28, hue: 0.1 + rnd() * 0.1, bright: broad ? 0.36 : 1.25 },
    );
  }
  return s.geometry();
}
