import type { Outfit } from "./people-cast.ts";

/**
 * The bodies of the people, made in code as plain numbers. Each person is a mesh of his own, so that clothes, hair
 * and bags can differ in shape as well. He stands straight and looks along +Z with +X at his left; the vertex shader
 * bends the joints.
 */

/** What moves a corner. */
export const LIMB = { body: 0, legLeft: 1, legRight: 2, armLeft: 3, armRight: 4, wheel: 5, paw: 6, umbrella: 7, skirt: 8, still: 9 } as const;
type Limb = (typeof LIMB)[keyof typeof LIMB];

/** Height of the ankle over the ground as a share of the person's own. */
export const SOLE = 0.045;
/** The same for the joints, the parts of the limbs, and one stride of both legs. */
const FRAME = { hip: 0.505, thigh: 0.235, shin: 0.225, shoulder: 0.815, upper: 0.165, fore: 0.15, stride: 0.71 } as const;

/** Lengths that the vertex shader needs for the joints, metres. */
export type Frame = { hip: number; thigh: number; shin: number; stride: number; shoulder: number; upper: number; fore: number; ride: boolean };
/** Angles of upper arm and forearm from hanging straight down, for a hand that holds something; null swings. */
export type Hold = readonly [upper: number, fore: number] | null;

type P = readonly [x: number, y: number, z: number];
type Ring = {
  at: P;
  /** Half sizes across the walk and along it. */
  r: readonly [number, number];
  color?: string;
  /** 0 above the first joint, 1 below it, 2 below the second one. */
  bend?: number;
};

/** Numbers of one corner: place and metres ahead along the path; normal and the light that reaches it; colour; bone; pivot. */
export type People = {
  place: number[];
  facing: number[];
  tone: number[];
  /** Person, limb, bend. */
  bone: number[];
  /** Turning point (y, z) of wheels and paws, and the radius or the beat. */
  pivot: number[];
  index: number[];
};

const linear = (c: number): number => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const known = new Map<string, readonly number[]>();
/** Square root of the linear colour, as a byte: dark cloth keeps its steps. */
function toneOf(hex: string): readonly number[] {
  const n = Number.parseInt(hex.slice(1), 16);
  const tone = known.get(hex) ?? [16, 8, 0].map((shift) => Math.round(Math.sqrt(linear(((n >> shift) & 255) / 255)) * 255));
  known.set(hex, tone);
  return tone;
}

const normalized = ([x, y, z]: P): P => {
  const l = Math.hypot(x, y, z) || 1;
  return [x / l, y / l, z / l];
};
const cross = (a: P, b: P): P => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

type Part = {
  limb: Limb;
  color: string;
  /** Metres ahead of the person on the path. */
  ahead?: number;
  pivot?: P;
  sides?: number;
  /** Which way the rings follow each other: down the body, or along the walk. */
  axis?: "y" | "z";
  shade?: number;
  /** How much light comes through the cloth, 0 to 1. */
  thin?: number;
  open?: boolean;
};

export class PeopleWriter {
  readonly out: People = { place: [], facing: [], tone: [], bone: [], pivot: [], index: [] };
  private person = 0;

  private corner(p: P, n: P, { limb, color, ahead = 0, pivot = [0, 0, 0], shade = 1, thin = 0 }: Part, bend: number): number {
    const { place, facing, tone, bone, pivot: pivots } = this.out;
    place.push(p[0], p[1], p[2], ahead);
    facing.push(...n, shade);
    tone.push(...toneOf(color), Math.round(thin * 255));
    bone.push(this.person, limb, bend, 0);
    pivots.push(...pivot);
    return place.length / 4 - 1;
  }

  /** A soft tube through rings. A ring that changes the colour starts a hard edge. */
  private loft(rings: readonly Ring[], part: Part): void {
    const { sides = 10, axis = "y", open = false } = part;
    const point = ({ at, r }: Ring, k: number): P => {
      const [c, s] = [Math.cos((k / sides) * Math.PI * 2), Math.sin((k / sides) * Math.PI * 2)];
      return axis === "y" ? [at[0] + c * r[0], at[1], at[2] + s * r[1]] : [at[0] + c * r[0], at[1] + s * r[1], at[2]];
    };
    const middle = rings.reduce<P>((sum, { at }) => [sum[0] + at[0] / rings.length, sum[1] + at[1] / rings.length, sum[2] + at[2] / rings.length], [0, 0, 0]);
    const ringAt = (i: number, color: string): number[] =>
      Array.from({ length: sides }, (_, k) => {
        const [a, b] = [rings[Math.max(0, i - 1)], rings[Math.min(rings.length - 1, i + 1)]];
        const [p, q, l, r] = [point(a, k), point(b, k), point(rings[i], k - 0.5), point(rings[i], k + 0.5)];
        const here = point(rings[i], k);
        let n = normalized(cross([q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - l[0], r[1] - l[1], r[2] - l[2]]));
        // Away from the axis of the tube, whichever way its rings run.
        const out: P = axis === "y" ? [here[0] - rings[i].at[0], 0, here[2] - rings[i].at[2]] : [here[0] - rings[i].at[0], here[1] - rings[i].at[1], 0];
        const flat = Math.hypot(...out) < 1e-4;
        const against: P = flat ? [here[0] - middle[0], here[1] - middle[1], here[2] - middle[2]] : out;
        if (n[0] * against[0] + n[1] * against[1] + n[2] * against[2] < 0) n = [-n[0], -n[1], -n[2]];
        return this.corner(here, n, { ...part, color }, rings[i].bend ?? 0);
      });
    let color = rings[0].color ?? part.color;
    let last = ringAt(0, color);
    const first = last;
    for (let i = 1; i < rings.length; i++) {
      const next = ringAt(i, color);
      for (let k = 0; k < sides; k++) {
        const q = (k + 1) % sides;
        this.out.index.push(last[k], next[k], next[q], last[k], next[q], last[q]);
      }
      const after = rings[i].color ?? color;
      last = after === color ? next : ringAt(i, after);
      color = after;
    }
    if (open) return;
    for (const [ring, { at, bend = 0, color: own }, way] of [[first, rings[0], -1], [last, rings[rings.length - 1], 1]] as const) {
      const along: P = axis === "y" ? [0, Math.sign(at[1] - middle[1]) || -way, 0] : [0, 0, Math.sign(at[2] - middle[2]) || way];
      const hub = this.corner(at, along, { ...part, color: own ?? (way === 1 ? color : part.color) }, bend);
      for (let k = 0; k < sides; k++) this.out.index.push(hub, ring[k], ring[(k + 1) % sides]);
    }
  }

  private ball(at: P, r: P, part: Part, rows = 6): void {
    this.loft(
      Array.from({ length: rows + 1 }, (_, i): Ring => {
        const a = (i / rows) * Math.PI;
        const s = Math.max(0.02, Math.sin(a));
        return { at: [at[0], at[1] + Math.cos(a) * r[1], at[2]], r: [s * r[0], s * r[2]] };
      }),
      { ...part, open: true },
    );
  }

  /** A thin straight rod. */
  private rod(a: P, b: P, r: number, part: Part, bends: readonly [number, number] = [0, 0], aheads: readonly [number, number] | null = null): void {
    const along = normalized([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const side = normalized(cross(along, Math.abs(along[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const up = cross(side, along);
    const ends = [a, b].map((p, e) =>
      Array.from({ length: 5 }, (_, k) => {
        const [c, s] = [Math.cos((k / 5) * Math.PI * 2), Math.sin((k / 5) * Math.PI * 2)];
        const n: P = [side[0] * c + up[0] * s, side[1] * c + up[1] * s, side[2] * c + up[2] * s];
        return this.corner([p[0] + n[0] * r, p[1] + n[1] * r, p[2] + n[2] * r], n, aheads ? { ...part, ahead: aheads[e] } : part, bends[e]);
      }),
    );
    for (let k = 0; k < 5; k++) {
      const q = (k + 1) % 5;
      this.out.index.push(ends[0][k], ends[0][q], ends[1][q], ends[0][k], ends[1][q], ends[1][k]);
    }
  }

  private box(x: readonly [number, number], y: readonly [number, number], z: readonly [number, number], part: Part): void {
    const at = (i: number, j: number, k: number): P => [x[i], y[j], z[k]];
    const face = (corners: readonly P[], n: P): void => {
      const [a, b, c, d] = corners.map((p) => this.corner(p, n, part, 0));
      this.out.index.push(a, b, c, a, c, d);
    };
    for (const s of [0, 1] as const) {
      const out = s * 2 - 1;
      face([at(s, 0, 0), at(s, 1, 0), at(s, 1, 1), at(s, 0, 1)], [out, 0, 0]);
      face([at(0, s, 0), at(1, s, 0), at(1, s, 1), at(0, s, 1)], [0, out, 0]);
      face([at(0, 0, s), at(1, 0, s), at(1, 1, s), at(0, 1, s)], [0, 0, out]);
    }
  }

  /** A wheel with a dark tyre and a few spokes, which turns as far as it rolls. */
  private wheel(x: number, z: number, r: number, thick: number, part: Omit<Part, "limb" | "color">, spokes: number): void {
    const pivot: P = [r, z, r];
    const wheel = { ...part, limb: LIMB.wheel, pivot } as const;
    const count = 16;
    const at = (k: number, rr: number, dx: number): P => [x + dx, r + Math.sin((k / count) * Math.PI * 2) * rr, z + Math.cos((k / count) * Math.PI * 2) * rr];
    const dark: Part = { ...wheel, color: "#1b1b1d" };
    for (let k = 0; k < count; k++) {
      const n: P = [0, Math.sin(((k + 0.5) / count) * Math.PI * 2), Math.cos(((k + 0.5) / count) * Math.PI * 2)];
      const inner = r - thick;
      for (const [corners, normal] of [
        [[at(k, r, -thick / 2), at(k + 1, r, -thick / 2), at(k + 1, r, thick / 2), at(k, r, thick / 2)], n],
        [[at(k, inner, thick / 2), at(k + 1, inner, thick / 2), at(k + 1, r, thick / 2), at(k, r, thick / 2)], [1, 0, 0]],
        [[at(k, inner, -thick / 2), at(k + 1, inner, -thick / 2), at(k + 1, r, -thick / 2), at(k, r, -thick / 2)], [-1, 0, 0]],
      ] as const) {
        const [a, b, c, d] = corners.map((p) => this.corner(p, normal, dark, 0));
        this.out.index.push(a, b, c, a, c, d);
      }
    }
    for (let k = 0; k < spokes; k++) {
      const a = (k / spokes) * Math.PI;
      const [dy, dz] = [Math.sin(a) * (r - thick), Math.cos(a) * (r - thick)];
      this.rod([x, r - dy, z - dz], [x, r + dy, z + dz], Math.min(0.006, thick * 0.3), { ...wheel, color: "#a8abb0" });
    }
  }

  /** One person with everything he has. */
  add(outfit: Outfit): { frame: Frame; holds: readonly [left: Hold, right: Hold] } {
    const { with: company } = outfit;
    const ride = company === "bicycle";
    const h = outfit.tall;
    const m = (share: number): number => share * h;
    // Someone on a saddle sits a little higher than he stands, and leans forward.
    const hip = ride ? m(0.555) : m(FRAME.hip);
    const frame: Frame = {
      hip,
      thigh: m(FRAME.thigh),
      shin: m(FRAME.shin),
      stride: m(FRAME.stride),
      shoulder: hip + m(FRAME.shoulder - FRAME.hip) * (ride ? 0.94 : 1),
      upper: m(FRAME.upper),
      fore: m(FRAME.fore),
      ride,
    };
    this.dress(outfit, frame);
    const holds: [Hold, Hold] = [null, null];
    if (company === "dog") {
      this.dog(outfit.tint ?? "#8a6a45", frame);
      holds[0] = [0.12, 0.62];
    } else if (company === "stroller") {
      this.stroller(outfit.tint ?? "#444b55");
      holds[0] = holds[1] = [0.32, 1.02];
    } else if (company === "bicycle") {
      this.bicycle(outfit.tint ?? "#444b55", frame);
      holds[0] = holds[1] = [0.62, 0.95];
    }
    if (outfit.umbrella && company !== "stroller") this.umbrella(outfit.umbrella, frame);
    this.person++;
    return { frame, holds };
  }

  private dress(o: Outfit, frame: Frame): void {
    const h = o.tall;
    const m = (share: number): number => share * h;
    const broad = o.broad ?? 1;
    const { hip, shoulder, ride } = frame;
    const rise = shoulder - hip;
    /** Place on the spine, 0 at the hips and 1 at the shoulders. */
    const lean = ride ? 0.36 : 0.02;
    const spine = (t: number, x = 0): P => [x, hip + rise * t, m(lean * 0.4) * t];
    const loose = o.top.loose ? 1.1 : 1;
    const [hips, waist, chest, shoulders] = o.waisted ? [0.098, 0.071, 0.08, 0.084] : [0.091, 0.085, 0.092, 0.1];
    const deep = (r: number, k: number): readonly [number, number] => [m(r) * broad * loose, m(r) * k * broad * loose];

    const isDress = o.legs.kind === "dress";
    const skirted = isDress || o.legs.kind === "skirt";
    const below = isDress ? o.top.color : o.legs.color;
    // Trousers up to the belt, then the shirt over it.
    this.loft(
      [
        { at: spine(-0.12), r: deep(hips * 0.8, 0.8), color: below },
        { at: spine(0.02), r: deep(hips, 0.78) },
        { at: spine(0.16), r: deep((hips + waist) / 2, 0.76) },
        { at: spine(0.2), r: deep(waist * 1.06, 0.78), color: below },
      ],
      { limb: LIMB.body, color: below, open: true },
    );
    const hem = skirted ? 0.27 : o.top.loose ? 0.02 : 0.14;
    this.loft(
      [
        { at: spine(hem), r: deep(skirted ? waist : hem < 0.1 ? hips * 1.05 : (hips + waist) / 2 + 0.004, 0.8) },
        { at: spine(0.36), r: deep(waist * 1.03, 0.78) },
        { at: spine(0.62), r: deep(chest * 0.98, 0.76) },
        { at: spine(0.82), r: deep(chest, 0.7) },
        { at: spine(0.94), r: deep(shoulders, 0.58) },
        { at: spine(1), r: deep(shoulders * 0.86, 0.56) },
        { at: spine(1.045), r: deep(shoulders * 0.56, 0.62) },
        { at: spine(1.07), r: [m(0.036), m(0.036)] },
      ],
      { limb: LIMB.body, color: o.top.color, sides: 12 },
    );

    // Neck and head look ahead, also over the handlebar.
    const top = spine(1.05);
    const q = (share: number): number => m(share) * (o.head ?? 1);
    const face: P = [0, top[1] + q(0.098), top[2] + q(ride ? 0.05 : 0.018)];
    this.loft([{ at: [0, top[1] - m(0.01), top[2]], r: [m(0.031), m(0.033)] }, { at: [0, face[1] - q(0.03), face[2] - q(0.01)], r: [m(0.03), m(0.033)] }], { limb: LIMB.body, color: o.skin, sides: 8, shade: 0.75, open: true });
    this.ball(face, [q(0.043), q(0.066), q(0.054)], { limb: LIMB.body, color: o.skin }, 8);
    this.ball([0, face[1] - q(0.008), face[2] + q(0.053)], [q(0.009), q(0.013), q(0.012)], { limb: LIMB.body, color: o.skin, sides: 5 }, 3);
    this.hair(o, face, q);

    for (const side of [1, -1] as const) {
      this.leg(o, frame, side);
      this.arm(o, frame, spine(0.93, side * m(shoulders * 1.1) * broad), side);
    }
    if (skirted) {
      const [from, to] = [hip + rise * 0.34, hip - m(isDress ? 0.2 : 0.17)];
      this.loft(
        [0, 0.3, 0.65, 1].map((t): Ring => ({
          at: [0, from + (to - from) * t, 0],
          r: deep(waist * 1.07 + (0.12 - waist) * Math.sqrt(t) * 1.15, 0.88),
          bend: t,
        })),
        { limb: LIMB.skirt, color: below, sides: 14, open: true, thin: 0.35 },
      );
    }
    if (o.bag?.kind === "backpack") {
      const z = spine(0.6)[2] - m(chest * 0.76);
      this.ball([0, hip + rise * 0.62, z - m(0.03)], [m(0.075), m(0.115), m(0.055)], { limb: LIMB.body, color: o.bag.color, sides: 10 }, 6);
    } else if (o.bag) {
      const x = -m(hips * 1.5) * broad;
      this.box([x - 0.05, x + 0.03], [hip - 0.1, hip + 0.2], [-0.15, 0.17], { limb: LIMB.body, color: o.bag.color });
      this.rod([x, hip + 0.2, -0.08], [-m(shoulders * 0.6), shoulder + 0.02, 0], 0.012, { limb: LIMB.body, color: o.bag.color });
      this.rod([x, hip + 0.2, 0.1], [-m(shoulders * 0.6), shoulder + 0.02, 0.02], 0.012, { limb: LIMB.body, color: o.bag.color });
    }
  }

  /** A shell over the head from the crown down to a line that may lie lower at the back than at the brow. */
  private cap(face: P, r: P, brow: number, nape: number, part: Part): void {
    const [sides, rows] = [14, 6];
    const points = Array.from({ length: rows + 1 }, (_, i) =>
      Array.from({ length: sides }, (_, k): readonly [at: P, n: P] => {
        const a = (k / sides) * Math.PI * 2;
        const back = 0.5 - 0.5 * Math.sin(a);
        const low = Math.acos(Math.max(-1, Math.min(1, brow + (nape - brow) * back ** 0.7)));
        const t = Math.max(0.02, (i / rows) * low);
        const d: P = [Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)];
        return [[face[0] + d[0] * r[0], face[1] + d[1] * r[1], face[2] + d[2] * r[2]], normalized([d[0] / r[0], d[1] / r[1], d[2] / r[2]])];
      }),
    );
    const at = points.map((ring) => ring.map(([p, n]) => this.corner(p, n, part, 0)));
    for (let i = 0; i < rows; i++)
      for (let k = 0; k < sides; k++) {
        const q = (k + 1) % sides;
        this.out.index.push(at[i][k], at[i + 1][k], at[i + 1][q], at[i][k], at[i + 1][q], at[i][q]);
      }
  }

  private hair({ hair, cut, hat }: Outfit, face: P, m: (share: number) => number): void {
    const part: Part = { limb: LIMB.body, color: hair };
    const [, y, z] = face;
    const over = (more: number): P => [m(0.043 + more), m(0.066 + more), m(0.054 + more)];
    // Somebody without hair on top still has a rim of it.
    if (cut === "bald") this.cap([0, y - m(0.012), z - m(0.006)], [m(0.0445), m(0.045), m(0.053)], 1, -0.5, part);
    else this.cap(face, over(cut === "short" ? 0.0085 : 0.011), 0.56, cut === "short" ? -0.55 : -0.75, part);
    if (cut === "bob" || cut === "long") {
      const low = cut === "bob" ? 0.055 : 0.135;
      this.loft(
        [
          { at: [0, y + m(0.02), z - m(0.02)], r: [m(0.052), m(0.046)] },
          { at: [0, y - m(0.03), z - m(0.026)], r: [m(0.056), m(0.04)] },
          { at: [0, y - m(low), z - m(0.034)], r: [m(0.05), m(0.028)] },
        ],
        part,
      );
    }
    if (cut === "tail")
      this.loft(
        [
          { at: [0, y + m(0.03), z - m(0.062)], r: [m(0.016), m(0.014)] },
          { at: [0, y - m(0.005), z - m(0.086)], r: [m(0.022), m(0.02)] },
          { at: [0, y - m(0.085), z - m(0.07)], r: [m(0.01), m(0.01)] },
        ],
        { ...part, sides: 7 },
      );
    if (cut === "bun") this.ball([0, y + m(0.05), z - m(0.052)], [m(0.025), m(0.024), m(0.025)], { ...part, sides: 8 }, 5);
    if (!hat) return;
    const cloth: Part = { limb: LIMB.body, color: hat.color, thin: 0.15 };
    if (hat.kind === "cap") {
      this.cap(face, over(0.0145), 0.42, 0.2, cloth);
      this.loft([{ at: [0, y + m(0.03), z + m(0.03)], r: [m(0.046), m(0.007)] }, { at: [0, y + m(0.022), z + m(0.1)], r: [m(0.034), m(0.004)] }], { ...cloth, axis: "z", sides: 8 });
      return;
    }
    this.loft(
      [
        { at: [0, y + m(0.03), z], r: [m(0.118), m(0.122)] },
        { at: [0, y + m(0.04), z], r: [m(0.056), m(0.062)] },
        { at: [0, y + m(0.085), z], r: [m(0.046), m(0.052)] },
      ],
      { ...cloth, sides: 14, open: false },
    );
  }

  /** One leg from the hip to the shoe. The rings beside a joint share its bend, so that the cloth stays closed. */
  private leg({ tall, broad = 1, skin, legs, shoes }: Outfit, { hip, thigh, shin }: Frame, side: 1 | -1): void {
    const m = (share: number): number => share * tall;
    const limb = side === 1 ? LIMB.legLeft : LIMB.legRight;
    const x = side * m(0.05) * broad;
    const knee = hip - thigh;
    const ankle = knee - shin;
    const wide = Math.sqrt(broad);
    const cloth = legs.kind === "trousers" ? 1.16 : 1;
    const ring = (y: number, r: number, bend: number, z = 0): Ring => ({ at: [x, y, z], r: [m(r) * wide, m(r) * wide * 1.06], bend });
    const bare = legs.kind !== "trousers";
    const hem = legs.kind === "shorts" ? 0.62 : 0.12;
    this.loft(
      [
        ring(hip + m(0.02), 0.05, 0),
        ring(hip - thigh * 0.4, 0.047 * cloth, 0),
        ...(bare ? [] : [ring(knee + m(0.045), 0.038 * cloth, 0.05)]),
        ...(bare ? [{ ...ring(hip - thigh * hem, 0.044, 0), color: skin }, ring(knee + m(0.045), 0.036, 0.05)] : []),
        ring(knee, 0.034 * cloth, 0.5, m(0.003)),
        ring(knee - m(0.045), 0.031 * cloth, 0.95),
        ring(knee - m(0.08), 0.034 * cloth, 1, -m(0.006)),
        ring(ankle + m(0.03), 0.022 * (bare ? 1 : 1.5), 1),
        ring(ankle + m(0.004), 0.023 * (bare ? 1 : 1.55), 1.2),
      ],
      { limb, color: bare && legs.kind !== "shorts" ? skin : legs.color, sides: 9, open: true },
    );
    if (legs.kind === "shorts") {
      // The leg of the shorts stands off the skin a little.
      this.loft([ring(hip + m(0.02), 0.053, 0), ring(hip - thigh * 0.35, 0.054, 0), ring(hip - thigh * 0.72, 0.053, 0)], { limb, color: legs.color, sides: 10, open: true });
    }
    const sole = ankle - m(SOLE);
    this.loft(
      [
        { at: [x, sole + m(0.026), -m(0.036)], r: [m(0.016), m(0.02)], bend: 2 },
        { at: [x, sole + m(0.03), -m(0.02)], r: [m(0.023), m(0.029)], bend: 2 },
        { at: [x, sole + m(0.027), m(0.035)], r: [m(0.024), m(0.026)], bend: 2 },
        { at: [x, sole + m(0.017), m(0.085)], r: [m(0.026), m(0.017)], bend: 2 },
        { at: [x, sole + m(0.012), m(0.108)], r: [m(0.015), m(0.011)], bend: 2 },
      ],
      { limb, color: shoes, axis: "z", sides: 8 },
    );
  }

  private arm({ tall, broad = 1, skin, top }: Outfit, { shoulder, upper, fore }: Frame, at: P, side: 1 | -1): void {
    const m = (share: number): number => share * tall;
    const limb = side === 1 ? LIMB.armLeft : LIMB.armRight;
    // The shader turns the arm about the shoulder's own height and depth.
    const pivot: P = [shoulder, at[2], 0];
    const elbow = shoulder - upper;
    const wrist = elbow - fore;
    const sleeves = top.sleeves;
    const [short, long] = [sleeves !== "none", sleeves === "long"];
    const cloth = top.loose ? 1.12 : 1.04;
    const x = (t: number): number => at[0] + side * m(0.018 * t);
    const ring = (y: number, r: number, bend: number, t: number): Ring => ({ at: [x(t), y, at[2]], r: [m(r) * Math.sqrt(broad), m(r) * Math.sqrt(broad) * 1.08], bend });
    const first = short ? top.color : skin;
    this.loft(
      [
        ring(shoulder + m(0.016), 0.008, 0, -0.5),
        ring(shoulder + m(0.009), 0.021, 0, -0.2),
        ring(shoulder - upper * 0.1, 0.0275 * (short ? cloth : 0.96), 0, 0),
        ring(shoulder - upper * 0.35, 0.027 * (short ? cloth : 0.95), 0, 0.2),
        { ...ring(shoulder - upper * 0.62, 0.027 * (short ? cloth * 1.05 : 0.9), 0, 0.35), color: long ? top.color : skin },
        ring(elbow + m(0.03), 0.0235 * (long ? cloth : 1), 0.05, 0.5),
        ring(elbow, 0.0225 * (long ? cloth : 1), 0.5, 0.55),
        ring(elbow - m(0.03), 0.022 * (long ? cloth : 1), 0.95, 0.6),
        { ...ring(wrist + m(0.02), 0.0155 * (long ? 1.25 : 1), 1, 0.9), color: skin },
        ring(wrist, 0.0145, 1, 1),
        ring(wrist - m(0.03), 0.021, 1, 1),
        ring(wrist - m(0.075), 0.012, 1, 1),
      ],
      { limb, color: first, sides: 8, pivot },
    );
  }

  /** The umbrella over the head, in the right hand. The shader folds it away while it is dry. */
  private umbrella(color: string, { shoulder }: Frame): void {
    const [x, y, z] = [-0.12, shoulder + 0.62, 0.16];
    const part: Part = { limb: LIMB.umbrella, color, thin: 0.5 };
    const rib = 16;
    const at = (k: number, r: number, up: number): P => [x + Math.cos((k / rib) * Math.PI * 2) * r, y + up, z + Math.sin((k / rib) * Math.PI * 2) * r];
    // Eight cloths between ribs: the seam lies a little higher than the cloth beside it.
    const rows = [[0.02, 0], [0.24, -0.045], [0.42, -0.13], [0.53, -0.24]] as const;
    for (let k = 0; k < rib; k++)
      for (let i = 0; i + 1 < rows.length; i++) {
        const drop = (n: number, r: number): number => (n % 2 === 0 ? 0 : -0.05 * (r / 0.53));
        const [[r0, y0], [r1, y1]] = [rows[i], rows[i + 1]];
        const corners = [at(k, r0, y0 + drop(k, r0)), at(k + 1, r0, y0 + drop(k + 1, r0)), at(k + 1, r1, y1 + drop(k + 1, r1)), at(k, r1, y1 + drop(k, r1))];
        const [a, b, d] = [corners[0], corners[1], corners[3]];
        let n = normalized(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [d[0] - a[0], d[1] - a[1], d[2] - a[2]]));
        if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
        const [p, q, r, s] = corners.map((c) => this.corner(c, n, part, 0));
        this.out.index.push(p, q, r, p, r, s);
      }
    this.rod([x, y + 0.05, z], [-0.21, shoulder - 0.2, 0.37], 0.009, { limb: LIMB.umbrella, color: "#2a2a2c" });
  }

  /** A dog that trots ahead at the end of its lead. */
  private dog(color: string, { hip }: Frame): void {
    const ahead = 1.25;
    const x = 0.12;
    const still: Part = { limb: LIMB.still, color, ahead };
    const r = 0.1;
    const y = 0.46;
    this.loft(
      [
        { at: [x, y + 0.02, -0.36], r: [0.045, 0.05] },
        { at: [x, y, -0.27], r: [r * 0.85, r * 0.98] },
        { at: [x, y + 0.01, -0.05], r: [r * 0.86, r * 0.95] },
        { at: [x, y - 0.01, 0.17], r: [r * 1.02, r * 1.28] },
        { at: [x, y + 0.03, 0.28], r: [r * 0.8, r] },
        { at: [x, y + 0.13, 0.36], r: [0.055, 0.065] },
      ],
      { ...still, axis: "z" },
    );
    this.loft([{ at: [x, y + 0.08, 0.28], r: [0.06, 0.07] }, { at: [x, y + 0.24, 0.38], r: [0.052, 0.058] }], { ...still, sides: 8 });
    this.ball([x, y + 0.27, 0.42], [0.06, 0.062, 0.08], still, 6);
    this.loft([{ at: [x, y + 0.26, 0.46], r: [0.04, 0.036] }, { at: [x, y + 0.245, 0.57], r: [0.024, 0.02], color: "#1c1816" }, { at: [x, y + 0.247, 0.585], r: [0.018, 0.016] }], { ...still, axis: "z", sides: 7 });
    for (const side of [1, -1]) this.ball([x + side * 0.052, y + 0.29, 0.385], [0.014, 0.05, 0.028], { ...still, sides: 6, shade: 0.75 }, 4);
    this.loft([{ at: [x, y + 0.05, -0.34], r: [0.025, 0.025] }, { at: [x, y + 0.2, -0.46], r: [0.018, 0.018] }, { at: [x, y + 0.31, -0.45], r: [0.007, 0.007] }], { ...still, sides: 6 });
    for (const [side, z, beat] of [[1, 0.17, 0], [-1, 0.17, 0.5], [1, -0.25, 0.5], [-1, -0.25, 0]] as const) {
      const at = x + side * 0.055;
      const top = y - 0.02;
      this.loft(
        [
          { at: [at, top, z], r: [0.042, 0.062] },
          { at: [at, top - 0.17, z - 0.01], r: [0.026, 0.032] },
          { at: [at, 0.05, z], r: [0.019, 0.021] },
          { at: [at, 0.012, z + 0.02], r: [0.024, 0.035] },
        ],
        { ...still, limb: LIMB.paw, pivot: [top, z, beat], sides: 7 },
      );
    }
    this.loft([{ at: [x, y + 0.14, 0.31], r: [0.062, 0.068], color: "#c8402f" }, { at: [x, y + 0.17, 0.335], r: [0.06, 0.066] }], { ...still, color: "#c8402f", sides: 8, open: true });
    // The lead hangs from the hand to the collar. Each piece follows the path by itself, so it bends around a corner.
    const hand: P = [0.24, hip + 0.02, 0.3];
    const pieces = 6;
    const point = (t: number): { p: P; ahead: number } => ({
      p: [hand[0] + (x - hand[0]) * t, hand[1] + (y + 0.2 - hand[1]) * t - Math.sin(t * Math.PI) * 0.1, 0],
      ahead: hand[2] + (ahead + 0.31 - hand[2]) * t,
    });
    for (let k = 0; k < pieces; k++) {
      const [a, b] = [point(k / pieces), point((k + 1) / pieces)];
      this.rod(a.p, b.p, 0.007, { limb: LIMB.still, color: "#c8402f" }, [0, 0], [a.ahead, b.ahead]);
    }
  }

  private stroller(color: string): void {
    const ahead = 0.82;
    const steel: Part = { limb: LIMB.still, color: "#8d9197", ahead };
    const cloth: Part = { limb: LIMB.still, color, ahead, thin: 0.2 };
    for (const side of [1, -1]) {
      const x = side * 0.25;
      this.wheel(x, -0.3, 0.14, 0.04, { ahead }, 3);
      this.wheel(side * 0.17, 0.4, 0.1, 0.045, { ahead }, 3);
      this.rod([x * 0.92, 0.14, -0.3], [x * 0.9, 0.62, 0.16], 0.013, steel);
      this.rod([side * 0.17, 0.1, 0.4], [x * 0.9, 0.62, -0.12], 0.013, steel);
      this.rod([x * 0.9, 0.56, -0.02], [x * 0.9, 1.02, -0.42], 0.014, steel);
    }
    this.rod([-0.23, 1.02, -0.42], [0.23, 1.02, -0.42], 0.018, { ...steel, color: "#1d1d20" });
    // Seat, foot rest and the roof, with a small passenger under it.
    this.loft(
      [
        { at: [0, 0.42, 0.3], r: [0.16, 0.05] },
        { at: [0, 0.46, 0.08], r: [0.2, 0.09] },
        { at: [0, 0.62, -0.14], r: [0.21, 0.17] },
        { at: [0, 0.8, -0.24], r: [0.19, 0.08] },
      ],
      { ...cloth, axis: "z" },
    );
    this.loft(
      [
        { at: [0, 0.78, -0.3], r: [0.21, 0.1] },
        { at: [0, 0.86, -0.2], r: [0.23, 0.2] },
        { at: [0, 0.93, -0.02], r: [0.22, 0.13] },
        { at: [0, 0.9, 0.1], r: [0.2, 0.06] },
      ],
      { ...cloth, axis: "z", open: true },
    );
    this.ball([0, 0.76, -0.02], [0.075, 0.085, 0.08], { limb: LIMB.still, color: "#d29d78", ahead, shade: 0.7 }, 5);
    this.box([-0.17, 0.17], [0.2, 0.32], [-0.26, 0.12], { ...steel, color: "#33363c", shade: 0.7 });
  }

  private bicycle(color: string, { hip }: Frame): void {
    const paint: Part = { limb: LIMB.still, color };
    const steel: Part = { limb: LIMB.still, color: "#9a9da2" };
    const r = hip * 0.36;
    const [rear, front] = [-0.3 * hip - 0.12, 0.72 * hip + 0.06];
    for (const z of [rear, front]) this.wheel(0, z, r, 0.045, {}, 5);
    const saddle: P = [0, hip - 0.07, -0.06];
    const crank: P = [0, hip * CRANK.high, CRANK.z];
    const head: P = [0, hip * 0.98, front - 0.2];
    const low: P = [0, hip * 0.72, front - 0.13];
    for (const [a, b] of [[crank, saddle], [crank, low], [[0, hip * 0.84, -0.03], [0, hip * 0.88, front - 0.17]], [crank, [0, r, rear]], [[0, hip * 0.8, -0.02], [0, r, rear]], [low, [0, r, front]], [low, head]] as const) this.rod(a, b, 0.019, paint);
    this.rod([-0.27, head[1] + 0.03, head[2] - 0.03], [0.27, head[1] + 0.03, head[2] - 0.03], 0.014, steel);
    this.loft([{ at: [0, saddle[1] + 0.03, -0.17], r: [0.08, 0.03] }, { at: [0, saddle[1] + 0.03, -0.02], r: [0.05, 0.025] }, { at: [0, saddle[1] + 0.03, 0.08], r: [0.02, 0.015] }], { limb: LIMB.still, color: "#1d1d20", axis: "z", sides: 7 });
    this.box([-0.16, 0.16], [r * 1.9 + 0.12, r * 1.9 + 0.32], [front - 0.02, front + 0.24], { limb: LIMB.still, color: "#8a6a45" });
  }
}

/** The pedals of a bicycle: metres ahead of the hips, and as shares of the hips' height how high they are and the crank's radius. */
export const CRANK = { z: 0.2, high: 0.317, r: 0.165 } as const;
