import { KINDS, type Model } from "./traffic.ts";

/**
 * The bodies of the cars, made in code. Every look is one row of a table that the vertex shader reads. All looks
 * share one order of corners, so that all cars of the city are one draw; what a look does not need falls together in
 * one point. x points to the car's left, y up, z ahead. What is painted on a body (windows, doors, lamps) is in
 * traffic-paint.ts.
 */

/** What a corner belongs to. The first three have their own drawing in the fragment. */
export const SKIN = { tub: 0, cabin: 1, wheel: 2, paint: 3, dark: 4, white: 5, sign: 6, metal: 7, board: 8, load: 9 } as const;
type Skin = (typeof SKIN)[keyof typeof SKIN];
type P = readonly [number, number, number];

/** How a look is painted: the number that the fragment reads. */
export const STYLE = { plain: 0, old: 1, trade: 2, taxi: 3, bus: 4 } as const;

type Form = {
  model: Model;
  style: number;
  /** Heights over the road: the lower edge, below the windows, the front edge of the bonnet, its end, the boot, the roof. */
  sill: number;
  belt: number;
  nose: number;
  cowl: number;
  deck: number;
  roof: number;
  /** Half widths of the cabin at its foot and at the roof, as shares of the widest line. */
  foot: number;
  roofWide: number;
  /** Metres from the middle, going back: foot of the windscreen, both ends of the roof, foot of the rear window. */
  screen: number;
  roofFront: number;
  roofRear: number;
  back: number;
  /** How much narrower the body is at its two ends, and from how far before them. */
  taper: { front: number; rear: number; from: number };
  wheel: number;
  /** Edges of the doors and the end of the side windows. */
  doors: readonly [front: number, middle: number, rear: number];
  glassEnd: number;
  /** Lower and upper edge of a lamp, and how far from the middle it begins. */
  head: readonly [number, number, number];
  tail: readonly [number, number, number];
  grille: readonly [low: number, high: number, half: number];
  /** The open bed of a pickup: where it begins, and its floor. */
  bed?: { from: number; floor: number };
  /** Behind this place only a low frame goes on, for a lorry. */
  frame?: number;
  dress?: (free: Free, form: Form, half: number, long: number) => void;
};

const SALOON: Form = {
  model: "saloon", style: STYLE.plain,
  sill: 0.2, belt: 0.93, nose: 0.74, cowl: 0.97, deck: 1.02, roof: 1.44, foot: 0.93, roofWide: 0.64,
  screen: 1.12, roofFront: 0.22, roofRear: -0.82, back: -1.78,
  taper: { front: 0.24, rear: 0.17, from: 1.05 }, wheel: 0.335,
  doors: [0.92, -0.14, -1.08], glassEnd: -1.42,
  head: [0.6, 0.72, 0.44], tail: [0.76, 0.9, 0.42], grille: [0.34, 0.56, 0.5],
};

/** Everything that drives or stands in the quarter. `lookOf` picks one for a car. */
export const LOOKS = {
  saloon: SALOON,
  old: {
    ...SALOON, style: STYLE.old,
    sill: 0.24, belt: 0.92, nose: 0.8, cowl: 0.94, deck: 0.94, roof: 1.4, foot: 0.94, roofWide: 0.7,
    screen: 0.84, roofFront: 0.36, roofRear: -0.78, back: -1.26,
    taper: { front: 0.07, rear: 0.06, from: 0.6 }, wheel: 0.32,
    doors: [0.74, -0.14, -0.98], glassEnd: -1.06, head: [0.58, 0.74, 0.5], tail: [0.62, 0.8, 0.36], grille: [0.56, 0.74, 0.42],
  },
  coupe: {
    ...SALOON,
    sill: 0.16, belt: 0.84, nose: 0.6, cowl: 0.86, deck: 0.92, roof: 1.25, roofWide: 0.6,
    screen: 0.72, roofFront: -0.1, roofRear: -0.62, back: -1.75, taper: { front: 0.27, rear: 0.12, from: 1.15 }, wheel: 0.35,
    doors: [0.62, -0.72, -0.72], glassEnd: -1.12, head: [0.5, 0.6, 0.5], tail: [0.68, 0.8, 0.34], grille: [0.24, 0.42, 0.56],
  },
  hatchback: {
    ...SALOON, model: "hatchback",
    belt: 0.96, nose: 0.78, cowl: 1, deck: 0.98, roof: 1.5, roofWide: 0.68,
    screen: 1.12, roofFront: 0.36, roofRear: -1.42, back: -1.9, taper: { front: 0.26, rear: 0.13, from: 0.9 }, wheel: 0.32,
    doors: [0.86, -0.12, -0.98], glassEnd: -1.36, head: [0.64, 0.79, 0.46], tail: [0.8, 1.02, 0.52], grille: [0.32, 0.54, 0.44],
  },
  suv: {
    ...SALOON, model: "suv",
    sill: 0.28, belt: 1.09, nose: 0.96, cowl: 1.14, deck: 1.1, roof: 1.68, roofWide: 0.7,
    screen: 1.1, roofFront: 0.36, roofRear: -1.66, back: -2.16, taper: { front: 0.17, rear: 0.12, from: 0.85 }, wheel: 0.38,
    doors: [0.86, -0.16, -1.14], glassEnd: -1.86, head: [0.8, 0.94, 0.5], tail: [0.92, 1.16, 0.58], grille: [0.56, 0.86, 0.46],
    dress: (free, { roof, roofRear, roofFront }, half) => {
      for (const s of [1, -1]) free.box([s * half * 0.62, roof + 0.055, (roofFront + roofRear) / 2], [0.022, 0.018, (roofFront - roofRear) / 2 - 0.12], SKIN.metal);
    },
  },
  /** A square one with a rack and a surfboard. */
  board: {
    ...SALOON, model: "suv", style: STYLE.old,
    sill: 0.36, belt: 1.14, nose: 1.04, cowl: 1.12, deck: 1.12, roof: 1.72, foot: 0.96, roofWide: 0.82,
    screen: 0.9, roofFront: 0.6, roofRear: -2.12, back: -2.3, taper: { front: 0.05, rear: 0.04, from: 0.5 }, wheel: 0.39,
    doors: [0.78, -0.16, -1.1], glassEnd: -2.0, head: [0.84, 1, 0.56], tail: [0.84, 1.06, 0.7], grille: [0.76, 1.02, 0.52],
    dress: (free, { roof }, half) => {
      for (const z of [0.2, -1.5]) free.box([0, roof + 0.09, z], [half * 0.78, 0.018, 0.022], SKIN.dark);
      free.plank([0.18, roof + 0.15, -0.72], 0.27, 1.22, 0.035);
    },
  },
  pickup: {
    ...SALOON, model: "pickup",
    sill: 0.38, belt: 1.17, nose: 1.1, cowl: 1.2, deck: 1.2, roof: 1.84, foot: 0.95, roofWide: 0.72,
    screen: 1.42, roofFront: 0.76, roofRear: -0.62, back: -0.86, taper: { front: 0.08, rear: 0.03, from: 0.6 }, wheel: 0.41,
    doors: [1.12, 0.06, -0.78], glassEnd: -0.74, head: [0.86, 1.06, 0.62], tail: [0.8, 1.12, 0.82], grille: [0.68, 1.02, 0.6],
    bed: { from: -0.98, floor: 0.85 },
  },
  /** An old one with a short cabin, with a ladder and boxes in its bed. */
  work: {
    ...SALOON, model: "pickup", style: STYLE.old,
    sill: 0.36, belt: 1.12, nose: 1.04, cowl: 1.12, deck: 1.12, roof: 1.76, foot: 0.95, roofWide: 0.76,
    screen: 1.24, roofFront: 0.78, roofRear: 0.02, back: -0.18, taper: { front: 0.05, rear: 0.03, from: 0.5 }, wheel: 0.38,
    doors: [1.04, -0.06, -0.06], glassEnd: -0.08, head: [0.8, 0.98, 0.62], tail: [0.76, 1.04, 0.82], grille: [0.74, 0.98, 0.56],
    bed: { from: -0.3, floor: 0.79 },
    dress: (free, { roof }, half, long) => {
      const top = roof + 0.08;
      for (const z of [-0.4, -long / 2 + 0.12]) {
        free.box([0, top, z], [half * 0.86, 0.025, 0.025], SKIN.dark);
        for (const s of [1, -1]) free.box([s * half * 0.86, (top + 1.1) / 2, z], [0.025, (top - 1.1) / 2, 0.025], SKIN.dark);
      }
      free.ladder(0.32, top + 0.06, -1.25, 1.62);
      free.box([-0.35, 1, -0.72], [0.42, 0.2, 0.26], SKIN.metal);
      free.box([0.42, 0.94, -1.8], [0.26, 0.14, 0.4], SKIN.load);
    },
  },
  taxi: {
    ...SALOON, model: "taxi", style: STYLE.taxi,
    dress: (free, { roof }) => free.box([0, roof + 0.13, -0.28], [0.34, 0.09, 0.12], SKIN.sign),
  },
  van: {
    ...SALOON, model: "van", style: STYLE.trade,
    sill: 0.3, belt: 1.22, nose: 0.98, cowl: 1.24, deck: 1.24, roof: 2.32, foot: 0.985, roofWide: 0.86,
    screen: 2.3, roofFront: 1.5, roofRear: -2.69, back: -2.77, taper: { front: 0.14, rear: 0.02, from: 0.8 }, wheel: 0.36,
    doors: [1.72, 0.62, -0.7], glassEnd: 0.72, head: [0.8, 1.02, 0.6], tail: [0.86, 1.3, 0.86], grille: [0.5, 0.78, 0.6],
  },
  /** The van of someone with a trade. */
  trade: {
    ...SALOON, model: "van", style: STYLE.trade,
    sill: 0.3, belt: 1.22, nose: 0.98, cowl: 1.24, deck: 1.24, roof: 2.26, foot: 0.985, roofWide: 0.86,
    screen: 2.3, roofFront: 1.5, roofRear: -2.69, back: -2.77, taper: { front: 0.14, rear: 0.02, from: 0.8 }, wheel: 0.36,
    doors: [1.72, 0.62, -0.7], glassEnd: 0.72, head: [0.8, 1.02, 0.6], tail: [0.86, 1.3, 0.86], grille: [0.5, 0.78, 0.6],
    dress: (free, { roof }, half) => {
      for (const z of [0.7, -2.1]) free.box([0, roof + 0.1, z], [half * 0.8, 0.02, 0.025], SKIN.dark);
      free.ladder(-0.36, roof + 0.16, -0.72, 1.9);
      free.box([0.45, roof + 0.17, -0.7], [0.06, 0.06, 1.5], SKIN.white);
    },
  },
  lorry: {
    ...SALOON, model: "lorry", style: STYLE.trade,
    sill: 0.42, belt: 1.5, nose: 1.2, cowl: 1.52, deck: 0.98, roof: 2.5, foot: 0.97, roofWide: 0.86,
    screen: 3.62, roofFront: 3.24, roofRear: 2.12, back: 2.02, taper: { front: 0.08, rear: 0, from: 0.5 }, wheel: 0.46,
    doors: [3.3, 2.3, 2.3], glassEnd: 2.36, head: [0.82, 1.02, 0.78], tail: [0.66, 0.86, 0.5], grille: [0.66, 1.16, 0.68],
    frame: 1.98,
    dress: (free, _, half, long) => free.box([0, 2.13, (1.86 - long / 2) / 2], [half, 1.17, (1.86 + long / 2) / 2], SKIN.white),
  },
  bus: {
    ...SALOON, model: "bus", style: STYLE.bus,
    sill: 0.3, belt: 1.16, nose: 1.14, cowl: 1.18, deck: 1.18, roof: 2.9, foot: 1, roofWide: 0.93,
    screen: 5.84, roofFront: 5.6, roofRear: -5.7, back: -5.83, taper: { front: 0.08, rear: 0.04, from: 0.4 }, wheel: 0.49,
    doors: [5.4, 4.2, -1], glassEnd: -5.5, head: [0.6, 0.8, 0.84], tail: [0.84, 1.14, 0.98], grille: [0.36, 0.54, 0.7],
    dress: (free, { roof }) => {
      free.box([0, roof + 0.12, 1.9], [0.78, 0.13, 1.1], SKIN.white);
      free.box([0, roof + 0.11, -3.5], [0.78, 0.12, 1.4], SKIN.white);
    },
  },
} satisfies Record<string, Form>;
export type Look = keyof typeof LOOKS;
export const LOOK_NAMES = Object.keys(LOOKS) as Look[];
const FORMS: readonly Form[] = Object.values(LOOKS);

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1): number => Math.max(a, Math.min(b, v));

/** A smooth line through points that are sorted from the front to the rear. */
function through(points: readonly (readonly [z: number, y: number])[], z: number): number {
  if (z >= points[0][0]) return points[0][1];
  for (let k = 1; k < points.length; k++) {
    const [a, b] = [points[k - 1], points[k]];
    if (z < b[0]) continue;
    const slope = (i: number): number => {
      if (i <= 0 || i >= points.length - 1) return 0;
      const [p, q, r] = [points[i - 1], points[i], points[i + 1]];
      const [m, n] = [(q[1] - p[1]) / (q[0] - p[0]), (r[1] - q[1]) / (r[0] - q[0])];
      return m * n <= 0 ? 0 : (2 * m * n) / (m + n);
    };
    const wide = b[0] - a[0];
    const t = (z - a[0]) / wide;
    const [m0, m1] = [slope(k - 1) * wide, slope(k) * wide];
    const [t2, t3] = [t * t, t * t * t];
    return (2 * t3 - 3 * t2 + 1) * a[1] + (t3 - 2 * t2 + t) * m0 + (3 * t2 - 2 * t3) * b[1] + (t3 - t2) * m1;
  }
  return points[points.length - 1][1];
}

/** Loose triangles for what only some looks have. */
class Free {
  /** Eight numbers a corner: place, skin, normal, and a number for the fragment. */
  readonly corners: number[] = [];
  /** From far away bars and rungs are less than a pixel, and left out. */
  private readonly fine: boolean;

  constructor(fine: boolean) {
    this.fine = fine;
  }

  tri(a: P, b: P, c: P, skin: Skin): void {
    const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(...n);
    if (l > 1e-9) for (const p of [a, b, c]) this.corners.push(...p, skin, n[0] / l, n[1] / l, n[2] / l, 0);
  }

  quad(a: P, b: P, c: P, d: P, skin: Skin): void {
    this.tri(a, b, c, skin);
    this.tri(a, c, d, skin);
  }

  box([x, y, z]: P, [w, h, l]: P, skin: Skin): void {
    if (!this.fine && [w, h, l].sort((a, b) => a - b)[1] < 0.04) return;
    const at = (sx: number, sy: number, sz: number): P => [x + sx * w, y + sy * h, z + sz * l];
    this.quad(at(-1, -1, 1), at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), skin);
    this.quad(at(1, -1, -1), at(-1, -1, -1), at(-1, 1, -1), at(1, 1, -1), skin);
    this.quad(at(1, -1, 1), at(1, -1, -1), at(1, 1, -1), at(1, 1, 1), skin);
    this.quad(at(-1, -1, -1), at(-1, -1, 1), at(-1, 1, 1), at(-1, 1, -1), skin);
    this.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), skin);
  }

  /** A surfboard: a pointed nose, a round tail. */
  plank([x, y, z]: P, half: number, long: number, thick: number): void {
    const sides = this.fine ? 14 : 6;
    const rim = (up: number): P[] =>
      Array.from({ length: sides }, (_, k): P => {
        const a = (k / sides) * Math.PI * 2;
        const c = Math.cos(a);
        return [x + Math.sin(a) * half * (c > 0 ? 1 - 0.35 * c * c : 1), y + up + Math.max(0, c) ** 3 * 0.07, z + c * long];
      });
    const [low, high] = [rim(0), rim(thick)];
    for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides;
      this.tri([x, y + thick * 1.3, z], high[k], high[n], SKIN.board);
      this.quad(low[k], low[n], high[n], high[k], SKIN.board);
    }
  }

  ladder(x: number, y: number, z: number, long: number): void {
    for (const s of [1, -1]) this.box([x + s * 0.2, y, z], [0.018, 0.035, long], SKIN.metal);
    for (let k = 0; k < 8; k++) this.box([x, y, z + ((k + 0.5) / 8 - 0.5) * 2 * long], [0.19, 0.014, 0.017], SKIN.metal);
  }
}

/** How fine a table is: points across a body and along it. */
type Grain = { fine: boolean; wheelSides: number; free: number };
const NEAR: Grain = { fine: true, wheelSides: 18, free: 720 };
const FAR: Grain = { fine: false, wheelSides: 7, free: 168 };

type Ring = { at: P[]; along: number[] };

/** Metres around a wheel that its arch leaves free. */
const ARCH = 0.065;

/** Cuts through the lower body from the front bumper to the rear one, each a half ring from the sill to the middle line. */
function tub(form: Form, grain: Grain, half: number, long: number, nose: number, axles: number): Ring[] {
  const { sill, belt, cowl, deck, taper, wheel, bed, frame, screen, back } = form;
  const [f, r] = [long / 2, -long / 2];
  const [front, rear] = [f - nose, f - nose - axles];
  const arch = wheel + ARCH;
  const ends: [z: number, share: number][] = grain.fine ? [[0, 0], [0, 0.8], [0.02, 0.92], [0.07, 0.985], [0.16, 1]] : [[0, 0], [0, 0.86], [0.1, 1]];
  const around = grain.fine ? [1.03, 1, 0.94, 0.78, 0.5, 0.17, -0.17, -0.5, -0.78, -0.94, -1, -1.03] : [1.03, 1, 0.6, -0.6, -1, -1.03];
  const spread = (a: number, b: number, count: number): number[] => Array.from({ length: count }, (_, k) => mix(a, b, (k + 1) / (count + 1)));
  /** Places between the two wheels: the walls at both ends of a bed or a cab need two cuts each. */
  const edge = bed?.from ?? frame;
  const [m0, m1] = [front - arch * 1.03, rear + arch * 1.03];
  const count = grain.fine ? 9 : 4;
  const middle = spread(m0, m1, count);
  if (edge !== undefined) {
    const near = middle.reduce((best, z, k) => (Math.abs(z - edge) < Math.abs(middle[best] - edge) ? k : best), 0);
    const first = Math.min(near, count - 2);
    middle[first] = edge + 0.02;
    middle[first + 1] = edge - 0.02;
    middle.sort((a, b) => b - a);
  }
  const behind = grain.fine ? 4 : 2;
  const last = spread(rear - arch * 1.03, r + ends[ends.length - 1][0], behind);
  if (bed) {
    last[behind - 2] = r + 0.2;
    last[behind - 1] = r + 0.17;
  }
  const cuts: [z: number, share: number][] = [
    ...ends.map(([d, share]): [number, number] => [f - d, share]),
    ...spread(f - ends[ends.length - 1][0], front + arch * 1.03, grain.fine ? 2 : 1).map((z): [number, number] => [z, 1]),
    ...around.map((k): [number, number] => [front + arch * k, 1]),
    ...middle.map((z): [number, number] => [z, 1]),
    ...around.map((k): [number, number] => [rear + arch * k, 1]),
    ...last.map((z): [number, number] => [z, 1]),
    ...[...ends].reverse().map(([d, share]): [number, number] => [r + d, share]),
  ];
  const top = [[f, form.nose - 0.05], [f - 0.12, form.nose], [f - 0.5, mix(form.nose, cowl, 0.42)], [screen + 0.05, cowl], [back - 0.05, Math.max(deck, cowl)], [r + 0.3, deck], [r, deck - 0.05]] as const;
  const shoulder = [[f, form.nose - 0.07], [f - 0.12, form.nose - 0.035], [screen + 0.1, belt], [back, belt], [r + 0.25, Math.min(deck, belt + 0.02)], [r, Math.min(deck, belt) - 0.05]] as const;

  return cuts.map(([z, share]) => {
    const inFrame = frame !== undefined && z < frame;
    const bulge = (from: number, end: number, much: number): number => 1 - much * clamp((Math.abs(z) - (Math.abs(end) - from)) / from) ** 2.4;
    const w = half * (inFrame ? 0.52 : bulge(taper.from, z > 0 ? f : r, z > 0 ? taper.front : taper.rear));
    let low = sill + 0.1 * clamp((Math.abs(z) - (long / 2 - 0.5)) / 0.5);
    for (const axle of [front, rear]) {
      const d = Math.abs(z - axle);
      if (d < arch * 1.01) low = Math.max(low, wheel + Math.sqrt(Math.max(0, arch * arch - d * d)));
    }
    if (inFrame) low = Math.min(low, 0.8);
    const crown = inFrame ? 0.98 : through(top, z);
    const h = inFrame ? 0.94 : Math.max(Math.min(through(shoulder, z), crown), low + 0.05);
    const isBed = bed !== undefined && z < bed.from && z > r + 0.18;
    const y = (t: number): number => mix(low, h, t);
    const half2: [number, number][] = grain.fine
      ? [
          [w * 0.9, low],
          [w * 0.972, y(0.1)],
          [w * 0.996, y(0.3)],
          [w, y(0.58)],
          [w * 0.99, y(0.8)],
          [w * 0.975, h - 0.05],
          [w * 0.955, h - 0.012],
          [w * 0.92, isBed ? h : mix(h, crown, 0.12)],
          isBed ? [w * 0.905, bed.floor] : [w * 0.72, mix(h, crown, 0.62)],
          isBed ? [w * 0.5, bed.floor] : [w * 0.36, mix(h, crown, 0.94)],
          [0, isBed ? bed.floor : crown],
        ]
      : [[w * 0.92, low], [w, y(0.4)], [w * 0.98, h - 0.04], [w * 0.92, h], isBed ? [w * 0.9, bed.floor] : [w * 0.6, mix(h, crown, 0.75)], [0, isBed ? bed.floor : crown]];
    // The face at each end runs together at its lower edge, because the ring is open there.
    const middleY = mix(low, crown, share > 0 ? 0.5 : 0);
    const points = half2.map(([x, yy]): P => [x * mix(share, 1, 0.4 * share), mix(middleY, yy, share), z]);
    return { at: points, along: points.map((_, k) => k / (points.length - 1)) };
  });
}

/** Cuts through the cabin from the foot of the windscreen to the foot of the rear window. */
function cabin(form: Form, grain: Grain, half: number): Ring[] {
  const { belt, cowl, deck, roof, foot, roofWide, screen, roofFront, roofRear, back } = form;
  const steps = grain.fine ? [0, 0.12, 0.36, 0.62, 0.84, 0.95, 1] : [0, 0.5, 1];
  const middle = grain.fine ? [0.2, 0.5, 0.8] : [0.5];
  const cuts: { z: number; t: number }[] = [
    ...steps.map((t) => ({ z: mix(screen, roofFront, t), t: t < 1 ? 1 - (1 - t) ** 1.12 : 1 })),
    ...middle.map((t) => ({ z: mix(roofFront, roofRear, t), t: 1 })),
    ...[...steps].reverse().map((t) => ({ z: mix(back, roofRear, t), t: t < 1 ? 1 - (1 - t) ** 1.12 : 1 })),
  ];
  const wb = half * foot;
  const wr = half * roofWide;
  return cuts.map(({ z, t }) => {
    const base = Math.min(belt, z > 0 ? cowl : deck) - 0.05;
    // The roof is a little lower at its ends than in its middle.
    const along = clamp((roofFront - z) / (roofFront - roofRear));
    const top = mix(z > (roofFront + roofRear) / 2 ? cowl - 0.02 : Math.max(deck, belt) - 0.02, roof - 0.045 * (2 * along - 1) ** 2, t);
    const wt = mix(wb - 0.03, wr, t);
    const x = (k: number): number => mix(wb, wt, k) + Math.sin(k * Math.PI) * 0.022;
    const edge = top - 0.05 * t;
    const crown = top + 0.028;
    const points: [number, number][] = grain.fine
      ? [[wb, base], [x(0.3), mix(belt, edge, 0.3)], [x(0.68), mix(belt, edge, 0.68)], [wt + 0.012, edge - 0.012], [wt - 0.022, mix(edge, top, 0.62)], [wt - 0.075, top], [wt * 0.5, mix(top, crown, 0.75)], [0, crown]]
      : [[wb, base], [wt, edge], [wt - 0.07, top], [0, crown]];
    if (t < 1) for (const p of points) p[1] = Math.max(p[1], base);
    // Glass is bent: its middle stands farther out than its sides.
    const bent = (px: number): number => (1 - (px / wb) ** 2) * (z > (roofFront + roofRear) / 2 ? 0.1 : -0.06) * (1 - t * 0.6);
    const at = points.map(([px, py]): P => [px, py, z + bent(px)]);
    // Up to 0.5 it is a side of the cabin, from there on its roof.
    const side = grain.fine ? 3 : 1;
    return { at, along: at.map((_, k) => (k <= side ? (k / side) * 0.45 : 0.55 + (0.45 * (k - side - 1)) / Math.max(1, at.length - side - 2))) };
  });
}

/** Corners of a skin through half rings and their mirror images, with soft normals. Written into `out` from `first` on. */
function loft(rings: readonly Ring[], skin: Skin, out: number[], index: number[] | null): void {
  const half = rings[0].at.length;
  const wide = half * 2 - 1;
  const first = out.length / 8;
  const point = (i: number, k: number): P => {
    const ring = rings[clamp(i, 0, rings.length - 1)];
    const [x, y, z] = ring.at[k < half ? k : wide - 1 - k];
    return [k < half ? x : -x, y, z];
  };
  for (let i = 0; i < rings.length; i++)
    for (let k = 0; k < wide; k++) {
      // The mean of the faces around a corner, each as heavy as it is large.
      const n = [0, 0, 0];
      const p = point(i, k);
      const around = [[-1, 0], [0, 1], [1, 0], [0, -1]] as const;
      for (let q = 0; q < 4; q++) {
        const [[ai, ak], [bi, bk]] = [around[q], around[(q + 1) % 4]];
        if (i + ai < 0 || i + bi < 0 || i + ai >= rings.length || i + bi >= rings.length) continue;
        if (k + ak < 0 || k + bk < 0 || k + ak >= wide || k + bk >= wide) continue;
        const [a, b] = [point(i + ai, k + ak), point(i + bi, k + bk)];
        const [u, v] = [[a[0] - p[0], a[1] - p[1], a[2] - p[2]], [b[0] - p[0], b[1] - p[1], b[2] - p[2]]];
        const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const l = Math.hypot(...c);
        if (l < 1e-9) continue;
        // Large faces lead, but a long thin one beside a corner does not bend it.
        const weight = 1 / Math.sqrt(l);
        for (let d = 0; d < 3; d++) n[d] -= c[d] * weight;
      }
      let l = Math.hypot(...n);
      // The ring at each end is one point in the middle of a flat face.
      if (l < 1e-9) [n[0], n[1], n[2], l] = [0, 0, i === 0 ? 1 : -1, 1];
      const { along } = rings[i];
      out.push(...p, skin, n[0] / l, n[1] / l, n[2] / l, along[k < half ? k : wide - 1 - k]);
      if (!index || i + 1 === rings.length || k + 1 === wide) continue;
      const at = first + i * wide + k;
      index.push(at, at + wide, at + 1, at + 1, at + wide, at + wide + 1);
    }
}

/** Four wheels: tread, wall and rim. The last number is 1 on the rim's side. */
function wheels(r: number, x: number, axles: readonly [number, number], sides: number, out: number[], index: number[] | null): void {
  const profile: readonly (readonly [radius: number, inside: number, nx: number, nr: number, face: number])[] = [
    [0.94, 0.2, -0.6, 0.8, 0], [1, 0.16, 0, 1, 0], [1, 0.045, 0.25, 0.97, 0], [0.93, 0.004, 0.86, 0.5, 1], [0.7, 0, 1, 0, 1], [0, 0.02, 1, 0, 1],
  ];
  for (const z of axles)
    for (const s of [1, -1]) {
      const first = out.length / 8;
      profile.forEach(([radius, inside, nx, nr, face], i) => {
        for (let k = 0; k < sides; k++) {
          const a = (k / sides) * Math.PI * 2;
          const [c, d] = [Math.cos(a), Math.sin(a)];
          out.push(s * (x - inside), r + d * r * radius, z + c * r * radius, SKIN.wheel, s * nx, d * nr, c * nr, face);
          if (!index || i + 1 === profile.length) continue;
          const [p, q] = [first + i * sides + k, first + i * sides + ((k + 1) % sides)];
          if (s > 0) index.push(p, p + sides, q, q, p + sides, q + sides);
          else index.push(p, q, p + sides, q, q + sides, p + sides);
        }
      });
    }
}

/** Texels at the start of a row: the left head lamp and tail lamp, then the measures that traffic-paint.ts reads. */
export const PARTS = { head: 0, tail: 1, size: 2, roofLine: 3, doors: 4, heads: 5, tails: 6, wheels: 7, grille: 8 } as const;
export const ROW_START = 9;

function build(form: Form, grain: Grain, index: number[] | null): { corners: number[]; parts: number[] } {
  const { long, wide, nose, axles } = KINDS.find((kind) => kind.model === form.model) ?? KINDS[0];
  const half = wide / 2;
  const [front, rear] = [long / 2 - nose, long / 2 - nose - axles];
  const corners: number[] = [];
  loft(tub(form, grain, half, long, nose, axles), SKIN.tub, corners, index);
  loft(cabin(form, grain, half), SKIN.cabin, corners, index);
  wheels(form.wheel, half - 0.02, [front, rear], grain.wheelSides, corners, index);

  const free = new Free(grain.fine);
  const [mirror, high] = [form.screen - 0.42, form.belt + 0.075];
  // Mirrors, and the dark floor under the car, which one sees through the arches.
  const small = form.wheel < 0.45;
  for (const s of [1, -1]) free.box([s * (small ? half * 0.955 + 0.055 : half + 0.1), high, form.style === STYLE.bus ? long / 2 + 0.05 : mirror], small ? [0.115, 0.062, 0.05] : [0.1, 0.17, 0.05], form.style === STYLE.plain ? SKIN.paint : SKIN.dark);
  free.box([0, 0.42, 0], [half * 0.78, 0.2, long / 2 - 0.55], SKIN.dark);
  form.dress?.(free, form, half, long);
  const start = corners.length / 8;
  const count = free.corners.length / 8;
  if (count > grain.free) throw new Error(`${count} loose corners`);
  corners.push(...free.corners, ...new Array<number>((grain.free - count) * 8).fill(0));
  if (index) for (let k = 0; k < grain.free; k++) index.push(start + k);

  const lamp = (z: number, [low, top, from]: readonly [number, number, number], taper: number): number[] => [(from * half + half * (1 - taper)) / 2, (low + top) / 2, z, 0];
  return {
    corners,
    parts: [
      ...lamp(long / 2, form.head, form.taper.front),
      ...lamp(-long / 2, form.tail, form.taper.rear),
      ...[long / 2, half, form.sill, form.belt],
      ...[form.screen, form.roofFront, form.roofRear, form.back],
      ...form.doors, form.glassEnd,
      ...[form.head[0], form.head[1], form.head[2] * half, form.roof],
      ...[form.tail[0], form.tail[1], form.tail[2] * half, form.style],
      ...[front, rear, form.wheel, form.wheel + ARCH],
      ...[form.grille[0], form.grille[1], form.grille[2] * half, form.cowl],
    ],
  };
}

export type ModelTable = { index: number[]; data: Float32Array<ArrayBuffer>; width: number; corners: number };

/** One row of texels a look: its measures, then two texels a corner. `index` is the same for all. */
export function modelTable(detail: boolean): ModelTable {
  const grain = detail ? NEAR : FAR;
  const index: number[] = [];
  const rows = FORMS.map((form, k) => build(form, grain, k === 0 ? index : null));
  const corners = rows[0].corners.length / 8;
  const width = ROW_START + corners * 2;
  const data = new Float32Array(width * rows.length * 4);
  rows.forEach((row, k) => {
    if (row.corners.length / 8 !== corners) throw new Error(`${LOOK_NAMES[k]} has another order of corners`);
    data.set(row.parts, k * width * 4);
    data.set(row.corners, (k * width + ROW_START) * 4);
  });
  return { data, width, corners, index };
}

/** Paints and how often one sees them. The desert keeps them bright. */
export const PAINTS = {
  white: [0.8, 0.8, 0.78],
  pearl: [0.7, 0.69, 0.65],
  silver: [0.5, 0.52, 0.54],
  steel: [0.27, 0.29, 0.31],
  sand: [0.5, 0.42, 0.31],
  bronze: [0.23, 0.17, 0.12],
  black: [0.018, 0.019, 0.022],
  night: [0.02, 0.032, 0.06],
  red: [0.42, 0.022, 0.018],
  wine: [0.16, 0.014, 0.02],
  blue: [0.03, 0.11, 0.34],
  sky: [0.24, 0.42, 0.52],
  green: [0.075, 0.13, 0.095],
  cab: [0.86, 0.47, 0.03],
  line: [0.05, 0.24, 0.3],
} as const satisfies Record<string, P>;
export type Paint = keyof typeof PAINTS;
export const PAINT_NAMES = Object.keys(PAINTS) as Paint[];

type Pick<T extends string> = Partial<Record<T, number>>;
const USUAL: Pick<Paint> = { white: 21, pearl: 8, silver: 15, steel: 11, sand: 9, bronze: 4, black: 14, night: 3, red: 6, wine: 2, blue: 4 };
const FADED: Pick<Paint> = { white: 8, silver: 6, sand: 12, bronze: 8, red: 7, wine: 5, sky: 9, green: 7, steel: 4 };
const TRADE: Pick<Paint> = { white: 80, silver: 8, sand: 5, blue: 4 };
const PAINTED: Record<Look, Pick<Paint>> = {
  saloon: USUAL,
  old: FADED,
  coupe: { red: 5, black: 3, white: 3, blue: 2, steel: 2 },
  hatchback: { ...USUAL, red: 10, blue: 9, sky: 6 },
  suv: USUAL,
  board: { sand: 5, sky: 3, green: 4 },
  pickup: { ...USUAL, sand: 11, red: 9 },
  work: FADED,
  taxi: { cab: 1 },
  van: TRADE,
  trade: TRADE,
  lorry: TRADE,
  bus: { line: 1 },
};
const DRIVEN: Record<Model, Pick<Look>> = {
  saloon: { saloon: 62, old: 25, coupe: 13 },
  hatchback: { hatchback: 1 },
  suv: { suv: 84, board: 16 },
  pickup: { pickup: 70, work: 30 },
  taxi: { taxi: 1 },
  van: { van: 55, trade: 45 },
  lorry: { lorry: 1 },
  bus: { bus: 1 },
};

/** One of several by weight; `dice` from 0 to 1. */
function pick<T extends string>(from: Pick<T>, dice: number): T {
  const all = Object.entries(from) as [T, number][];
  let left = dice * all.reduce((sum, [, weight]) => sum + weight, 0);
  return (all.find(([, weight]) => (left -= weight) < 0) ?? all[0])[0];
}
/** Another number from 0 to 1 out of a car's own one. */
const from = (seed: number, by: number): number => (seed * by) % 1;

/** What a car of a kind looks like, by its seed: numbers of its look and its paint. */
export function lookOf(model: Model, seed: number): { look: number; paint: number } {
  const look = pick(DRIVEN[model], from(seed, 3571));
  return { look: LOOK_NAMES.indexOf(look), paint: PAINT_NAMES.indexOf(pick(PAINTED[look], from(seed, 7919))) };
}
/** Size of the body that a look has in the traffic. */
export const sizeOf = (look: number): readonly [half: number, wide: number, tall: number] => {
  const { long, wide, tall } = KINDS.find(({ model }) => model === FORMS[look].model) ?? KINDS[0];
  return [long / 2, wide / 2, tall];
};
