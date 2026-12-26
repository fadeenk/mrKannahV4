import { Color, Vector3, type BufferGeometry } from "three";
import { KeyWriter, type Cell, type Skin } from "./key-writer.ts";
import { STREET_Y } from "./layout.ts";
import type { Point3 } from "./shape-writer.ts";
import { discLetter, strokesOf, type Spot, type Stroke } from "./sign-letters.ts";
import { GRID } from "./traffic-roads.ts";

/**
 * The famous roadside sign, square to the road, with its legs on the middle of the island. It faces the balcony from
 * between the place where the dragon breaks the street and the next crossing, larger than it is, so that its words
 * read from the rail on a phone. All other numbers of the sign are its own metres.
 */
export const SIGN = { x: GRID.x, z: 72, scale: 1.65 } as const;

/**
 * What a corner of the sign is, for the shader, and what its `cell` holds.
 * panel: place on the sheet of letters, place on the panel. paint: ribs around it, their depth, dirt, shade.
 * disc, letter, redTube, whiteTube: place on the sheet, share of the disc's radius, number of the disc.
 * star, starTube: 0 at the edge to 1 at the middle, 1 on a short point. frame: metres along the edge, metres before the
 * middle of the wall, 0 wall 1 front 2 inner side, share of the way across. bulb: its number.
 */
export const PART = { panel: 0, paint: 1, bulb: 2, disc: 3, star: 4, lamp: 5, frame: 6, letter: 7, redTube: 8, whiteTube: 9, starTube: 10 } as const;

/** The sheet of letters, from its top: the front, a row with a square for each disc and the maker's mark, the back. */
export const SHEET = { wide: 6.2, panel: 3.2, disc: 0.68, high: 3.2 * 2 + 0.68 } as const;
/** Where the maker's mark lies on the sheet, and how many times larger than on the sign. */
export const MARK = { x: 5.48, y: SHEET.panel + SHEET.disc / 2, times: 4 } as const;

/** The seven discs of the first word, and the round bulbs along the edge. */
export const DISCS = Array.from({ length: 7 }, (_, i) => ({ u: -2.1 + i * 0.67, v: 0.93 + 0.14 * Math.sin((i / 6) * Math.PI * 0.62), r: 0.335 }));
export const BULBS = 84;
/** Middle of the cabinet over the street. */
export const MIDDLE = 4.62;
/** How far the two legs stand to the left of that middle; then half their width and depth, and their top. */
export const POLES = [-1.66, -0.42] as const;
export const LEGS = { half: 0.165, deep: 0.17, top: 2.68, bar: 2.46 } as const;
export const STAR = { u: -1.04, v: 2.03, edge: 0.185, fold: 0.26 } as const;
/** Half the depth of the cabinet: its wall, the lip of its frame, and the lit panel inside the frame. */
export const DEEP = { wall: 0.25, lip: 0.272, panel: 0.225 } as const;
/** A disc from back to front: its tin, its face inside the rim, its letter and the neon. */
export const DISC_DEEP = { back: 0.285, face: 0.455, rim: 0.47, letter: 0.485, tube: 0.505 } as const;
/** How far a bulb stands out of the wall. */
export const BULB_OUT = 0.116;
/** The footing around the middle between the legs, and how far before it the two lamps stand on the ground. */
export const FOOT = { half: 1.06, deep: 0.48, high: 0.27, lamp: 1.62 } as const;

const TAU = Math.PI * 2;

/** A quarter of the cabinet's outline: a straight edge from the top, then a round end. */
const quarter: readonly Spot[] = [
  [0, 1.57],
  ...Array.from({ length: 14 }, (_, i): Spot => {
    const t = i / 14;
    const [a, b, c, d] = [(1 - t) ** 3, 3 * t * (1 - t) ** 2, 3 * t * t * (1 - t), t ** 3];
    return [2.2 * a + 2.86 * b + 3.06 * c + 3.06 * d, 0.69 * a + 0.426 * b + 0.26 * c];
  }),
];
/** The whole outline, counter-clockwise from its right end. */
export const outline: readonly Spot[] = [
  [3.06, 0],
  ...quarter.slice(1).reverse(),
  ...quarter.map(([u, v]): Spot => [-u, v]),
  [-3.06, 0],
  ...quarter.slice(1).reverse().map(([u, v]): Spot => [-u, -v]),
  ...quarter.map(([u, v]): Spot => [u, -v]),
];
/** Metres along the outline to each of its places, and all around. */
const far = [0];
for (let i = 1; i <= outline.length; i++) {
  const [a, b] = [outline[i - 1], outline[i % outline.length]];
  far.push(far[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
}
export const AROUND = far[outline.length];
/** The outline's places with its two sharp corners twice, so that each side of a corner keeps its own light. */
const crisp = outline.flatMap(([u], i) => (u === 0 ? [i, i] : [i]));

/** Directions out of the outline at each place, as long as an edge has to move for one metre. */
const outward = outline.map(([u, v], i): Spot => {
  const n = outline.length;
  const [a, b] = [outline[(i - 1 + n) % n], outline[(i + 1) % n]];
  const [p, q] = [Math.hypot(u - a[0], v - a[1]), Math.hypot(b[0] - u, b[1] - v)];
  const [n1, n2] = [[(v - a[1]) / p, -(u - a[0]) / p], [(b[1] - v) / q, -(b[0] - u) / q]];
  const [x, y] = [n1[0] + n2[0], n1[1] + n2[1]];
  const long = x * n1[0] + y * n1[1];
  return [x / long, y / long];
});
/** The outline moved outward by some metres, or inward. */
export const grown = (by: number): Spot[] => outline.map(([u, v], i) => [u + outward[i][0] * by, v + outward[i][1] * by]);

/** Places at equal steps along the outline, with the direction out of it. */
function evenly(count: number): { at: Spot; out: Spot }[] {
  return Array.from({ length: count }, (_, k) => {
    const along = ((k + 0.5) / count) * AROUND;
    const i = far.findIndex((f) => f > along);
    const t = (along - far[i - 1]) / (far[i] - far[i - 1]);
    const [a, b] = [outline[i - 1], outline[i % outline.length]];
    const [du, dv, long] = [b[0] - a[0], b[1] - a[1], far[i] - far[i - 1]];
    return { at: [a[0] + du * t, a[1] + dv * t], out: [dv / long, -du / long] };
  });
}

/** A place of the sign in the world: `u` to the right of who stands before it, `v` up from the cabinet's middle, `w` toward the balcony. */
export function worldOf(u: number, v: number, w: number): Point3 {
  const { x, z, scale } = SIGN;
  // The legs, not the cabinet, stand on the middle of the island.
  const middle = x + ((POLES[0] + POLES[1]) / 2) * scale;
  return [middle - u * scale, STREET_Y + (MIDDLE + v) * scale, z - w * scale];
}
/** The same for who stands behind it: everything on this side is written as if it were the front. */
const behind = (u: number, v: number, w: number): Point3 => worldOf(-u, v, -w);

type Place = typeof worldOf;
type Spot3 = readonly [u: number, v: number, w: number];
type Pattern = (u: number, v: number) => Cell;

const paint = (hex: string, cell?: Skin["cell"]): Skin => ({ color: new Color(hex), kind: PART.paint, cell });
const circle = (u: number, v: number, r: number, sides: number): Spot[] => Array.from({ length: sides }, (_, i) => [u + Math.cos((i / sides) * TAU) * r, v + Math.sin((i / sides) * TAU) * r]);

/** The sign in three dimensions, whole on every side. */
export function signPlan(): { geometry: BufferGeometry; triangles: number } {
  const out = new KeyWriter(20000);
  const loop = (place: Place, spots: readonly Spot[], w: number): Point3[] => spots.map(([u, v]) => place(u, v, w));
  const box = ([u0, u1]: Spot, [v0, v1]: Spot, [w0, w1]: Spot, skin: Skin): void => {
    const [a, b] = [worldOf(u1, v0, w1), worldOf(u0, v1, w0)];
    out.box([a[0], b[0]], [a[1], b[1]], [a[2], b[2]], skin);
  };
  const fan = (place: Place, spots: readonly Spot[], w: number, skin: Skin, cell: Pattern, [cu, cv]: Spot = [0, 0]): void => {
    const n = new Vector3(0, 0, place === worldOf ? -1 : 1);
    const hub = out.corner(place(cu, cv, w), n, { ...skin, cell: cell(cu, cv) });
    const rim = spots.map(([u, v]) => out.corner(place(u, v, w), n, { ...skin, cell: cell(u, v) }));
    rim.forEach((a, i) => out.triangle(hub, a, rim[(i + 1) % rim.length]));
  };
  const cabinet = { out, loop, fan };
  buildCabinet(cabinet);
  buildBulbs(out);
  buildDiscs({ ...cabinet, box });
  buildStar(out);
  buildLegs(out, box);
  return { geometry: out.geometry(), triangles: out.triangles };
}

type Tools = {
  out: KeyWriter;
  loop: (place: Place, spots: readonly Spot[], w: number) => Point3[];
  fan: (place: Place, spots: readonly Spot[], w: number, skin: Skin, cell: Pattern, hub?: Spot) => void;
  box: (u: Spot, v: Spot, w: Spot, skin: Skin) => void;
};

/** A yellow wall all around, and on both sides a frame around a lit panel. */
function buildCabinet({ out, loop, fan }: Omit<Tools, "box">): void {
  const yellow = new Color("#e6a800");
  const ring = (place: Place, by: number, w: number): Point3[] => {
    const spots = grown(-by);
    return loop(place, crisp.map((i) => spots[i]), w);
  };
  const along = (turn: number): number => {
    const i = Math.round(turn * crisp.length);
    return i === crisp.length ? AROUND : far[crisp[i]];
  };
  const strip = (place: Place, [by0, w0]: Spot, [by1, w1]: Spot, zone: number): void =>
    out.loft([ring(place, by0, w0), ring(place, by1, w1)], {
      color: yellow,
      kind: PART.frame,
      // Seen from behind the outline runs the other way around.
      cell: (turn, t) => [place === worldOf ? along(turn) : AROUND * 1.5 - along(turn), w0 + (w1 - w0) * t, zone, t],
    });
  strip(worldOf, [0, -DEEP.wall], [0, DEEP.wall], 0);
  [worldOf, behind].forEach((place, side) => {
    strip(place, [0, DEEP.wall], [0.02, DEEP.lip], 1);
    strip(place, [0.02, DEEP.lip], [0.125, DEEP.lip], 1);
    strip(place, [0.125, DEEP.lip], [0.15, DEEP.panel], 2);
    const top = side * (SHEET.panel + SHEET.disc) + SHEET.panel / 2;
    fan(place, grown(-0.15), DEEP.panel, { color: new Color("#eef0ee"), kind: PART.panel }, (u, v) => [u / SHEET.wide + 0.5, 1 - (top - v) / SHEET.high, u, v]);
  });
}

/** Round lamps on short sockets along the middle of the wall. */
function buildBulbs(out: KeyWriter): void {
  const SIDES = 9;
  const turns = Array.from({ length: SIDES + 1 }, (_, k): Spot => [Math.cos((k / SIDES) * TAU), Math.sin((k / SIDES) * TAU)]);
  const socket = paint("#b9b2a0");
  const glass: Skin = { color: new Color("#ffd896"), kind: PART.bulb };
  // Distance from the wall, radius, and the way that the surface looks: out of the wall, and away from the axis.
  const body = (rings: readonly (readonly [number, number, number])[], skin: Skin, { at, out: d }: { at: Spot; out: Spot }): void => {
    const n = new Vector3();
    const rows = rings.map(([off, r, up]) =>
      turns.map(([c, s]) => {
        const flat = Math.sqrt(1 - up * up);
        n.set(-(d[0] * up - d[1] * c * flat), d[1] * up + d[0] * c * flat, -s * flat);
        return out.corner(worldOf(at[0] + d[0] * off - d[1] * c * r, at[1] + d[1] * off + d[0] * c * r, s * r), n, skin);
      }),
    );
    for (let j = 1; j < rows.length; j++)
      for (let i = 0; i < SIDES; i++) {
        const [a, b, c, e] = [rows[j - 1][i], rows[j - 1][i + 1], rows[j][i + 1], rows[j][i]];
        out.triangle(a, b, c);
        if (rings[j][1] > 0) out.triangle(a, c, e);
      }
  };
  evenly(BULBS).forEach((spot, i) => {
    body([[-0.004, 0.03, 0.1], [0.036, 0.024, 0.3], [0.037, 0.012, 1]], socket, spot);
    body([[0.034, 0.017, -0.1], [0.055, 0.025, -0.45], [0.079, 0.037, 0.05], [0.104, 0.027, 0.72], [BULB_OUT, 0, 1]], { ...glass, cell: [i, 0, 0, 0] }, spot);
  });
}

/** Tins that stand before the upper edge: a raised letter with a bent tube of neon on each, and a ring of neon at its rim. */
function buildDiscs({ out, loop, fan, box }: Tools): void {
  const SIDES = 40;
  const tin: Skin = { color: new Color("#e6e6e0"), kind: PART.disc };
  const ribs = paint("#b4b8b6", (turn) => [turn * 72, 1, 0, 0]);
  const { back, face, rim, letter, tube } = DISC_DEEP;
  DISCS.forEach(({ u, v, r }, i) => {
    const middle = (i + 0.5) * SHEET.disc;
    const cell: Pattern = (pu, pv) => [(middle + pu - u) / SHEET.wide, 1 - (SHEET.panel + SHEET.disc / 2 - (pv - v)) / SHEET.high, Math.hypot(pu - u, pv - v) / r, i];
    const inner = r - 0.018;
    out.loft([loop(worldOf, circle(u, v, r, SIDES), back), loop(worldOf, circle(u, v, r, SIDES), rim)], ribs);
    const lip = (r0: number, r1: number): Skin => ({ ...tin, cell: (turn, t) => cell(u + Math.cos(turn * TAU) * (r0 + (r1 - r0) * t), v + Math.sin(turn * TAU) * (r0 + (r1 - r0) * t)) });
    out.loft([loop(worldOf, circle(u, v, r, SIDES), rim), loop(worldOf, circle(u, v, inner, SIDES), rim)], lip(r, inner));
    out.loft([loop(worldOf, circle(u, v, inner, SIDES), rim), loop(worldOf, circle(u, v, inner, SIDES), face)], lip(inner, inner));
    fan(worldOf, circle(u, v, inner, SIDES), face, tin, cell, [u, v]);
    fan(behind, circle(-u, v, r, SIDES), -back, paint("#8f9492"), () => [0, 0, 0, 0], [-u, v]);
    // The box with its wires, for the discs that show above the cabinet from behind.
    if (i < 2 || i > 4) box([u - 0.2, u + 0.2], [v + 0.02, v + 0.16], [back - 0.09, back], paint("#7d8380"));

    const red: Skin = { color: new Color("#c01822"), kind: PART.letter };
    const neon = (kind: number, spots: readonly Spot3[]): void =>
      out.tube(spots.map((s) => worldOf(...s)), 0.011, { color: new Color("#efe6dc"), kind, cell: (_, t) => cell(...([0, 1].map((k) => spots[Math.round(t * (spots.length - 1))][k]) as [number, number])) }, 5);
    const word = discLetter("WELCOME"[i]);
    for (const { spots, cut } of strokesOf({ ...word, at: [u, v] }, 6)) {
      relief(out, { spots, cut }, word.thick / 2, [face, letter], red, cell);
      const [a, b] = [spots[0], spots[spots.length - 1]];
      const ends = [a, b].map(([pu, pv]): Spot => [u + (pu - u) * 0.94, v + (pv - v) * 0.94]);
      neon(PART.redTube, [[...ends[0], letter], [...ends[0], tube], ...spots.slice(1, -1).map(([pu, pv]): Spot3 => [pu, pv, tube]), [...ends[1], tube], [...ends[1], letter]]);
    }
    const round = r - 0.036;
    const onRing = (turn: number, radius: number, w: number): Spot3 => [u + Math.cos(turn) * radius, v + Math.sin(turn) * radius, w];
    const [from, all] = [TAU * 0.27, TAU * 0.96];
    neon(PART.whiteTube, [
      onRing(from, round - 0.06, face),
      onRing(from, round - 0.045, rim + 0.022),
      ...Array.from({ length: 35 }, (_, k) => onRing(from + (k / 34) * all, round, rim + 0.012)),
      onRing(from + all, round - 0.045, rim + 0.022),
      onRing(from + all, round - 0.06, face),
    ]);
    for (const turn of [0.42, 0.64, 0.9]) {
      const [cu, cv] = onRing(turn * TAU, round, 0);
      box([cu - 0.012, cu + 0.012], [cv - 0.012, cv + 0.012], [face, rim + 0.016], paint("#22252a"));
    }
  });
}

/** Flat bars with square corners along a stroke, raised from one depth to another. */
function relief(out: KeyWriter, { spots, cut }: Stroke, half: number, [low, top]: Spot, skin: Skin, cell: Pattern): void {
  const last = spots.length - 1;
  const closed = Math.hypot(spots[0][0] - spots[last][0], spots[0][1] - spots[last][1]) < 1e-6;
  const way = (i: number): Spot => {
    const [a, b] = [spots[i], spots[i + 1]];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    return [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
  };
  const beside = spots.map((_, i): Spot => {
    const before = i > 0 ? way(i - 1) : closed ? way(last - 1) : way(0);
    const after = i < last ? way(i) : closed ? way(0) : way(last - 1);
    if ((i === 0 && cut[0]) || (i === last && cut[1])) return [-half / after[1], 0];
    const [x, y] = [-before[1] - after[1], before[0] + after[0]];
    const long = Math.max(x * -before[1] + y * before[0], 0.35);
    return [(x / long) * half, (y / long) * half];
  });
  const [left, right] = [1, -1].map((side) => spots.map(([u, v], i): Spot => [u + beside[i][0] * side, v + beside[i][1] * side]));
  const plate = (corners: readonly (readonly [Spot, number])[]): void =>
    out.face(corners.map(([[u, v], w]) => worldOf(u, v, w)), { ...skin, cell }, corners.map(([spot]) => spot));
  for (let i = 0; i < last; i++) {
    plate([[right[i], top], [right[i + 1], top], [left[i + 1], top], [left[i], top]]);
    plate([[left[i + 1], low], [left[i], low], [left[i], top], [left[i + 1], top]]);
    plate([[right[i], low], [right[i + 1], low], [right[i + 1], top], [right[i], top]]);
  }
  if (closed) return;
  plate([[left[0], low], [right[0], low], [right[0], top], [left[0], top]]);
  plate([[right[last], low], [left[last], low], [left[last], top], [right[last], top]]);
}

/** Four long points and four short ones, folded along the middle of each, with neon along their edges on both sides. */
function buildStar(out: KeyWriter): void {
  const { edge, fold } = STAR;
  const RED = new Color("#c8330f");
  for (const place of [worldOf, behind]) {
    const u0 = place === worldOf ? STAR.u : -STAR.u;
    const ray = (i: number, share = 1): Spot => {
      const r = (i % 2 ? 0.2 : i % 4 ? 0.64 : i % 8 ? 1 : 0.92) * share;
      return [u0 + Math.cos((i / 16) * TAU) * r, STAR.v + Math.sin((i / 16) * TAU) * r];
    };
    for (let i = 0; i < 16; i++) {
      const [tip, next] = [ray(i), ray(i + 1)];
      const short = Math.floor(((i + 1) % 16) / 2) % 2;
      out.face([place(...tip, edge), place(...next, edge), place(u0, STAR.v, fold)], { color: RED, kind: PART.star, cell: (_, v) => [v, short, 0, 0] }, [[0, 0], [0, 0], [0, 1]]);
      if (place === worldOf) out.face([place(...tip, -edge), place(...next, -edge), place(...next, edge), place(...tip, edge)], paint("#7d1a0c"));
    }
    for (let i = 0; i < 16; i += 2) {
      const tube = [ray(i - 1, 0.92), ray(i, 0.95), ray(i + 1, 0.92)].map(([u, v]) => place(u, v, edge + 0.032));
      out.tube(tube, 0.012, { color: new Color("#f0dcc0"), kind: PART.starTube, cell: [0.1, (i / 2) % 2, 0, 0] }, 5);
    }
  }
}

/** Two legs on one footing, with what the electricians left on them, and lamps on the ground that look up. */
function buildLegs(out: KeyWriter, box: Tools["box"]): void {
  const { half, deep, top, bar } = LEGS;
  const [ground, floor] = [-MIDDLE, -MIDDLE + FOOT.high];
  const middle = (POLES[0] + POLES[1]) / 2;
  const [concrete, steel, grey] = [paint("#a9a59b", (_, v) => [0, 0, 1 - v, 0]), paint("#3b4047"), paint("#8b9196")];
  box([middle - FOOT.half, middle + FOOT.half], [ground, floor - 0.07], [-FOOT.deep, FOOT.deep], concrete);
  box([middle - FOOT.half + 0.06, middle + FOOT.half - 0.06], [floor - 0.07, floor], [-FOOT.deep + 0.06, FOOT.deep - 0.06], paint("#b4b0a6"));

  for (const u of POLES) {
    // Where the cabinet's lower edge meets the leg.
    const under = -1.57 + Math.abs(u) * 0.4;
    const part = (v0: number, v1: number, dirt: Spot, shade: Spot): void =>
      box([u - half, u + half], [v0, v1], [-deep, deep], paint("#1d6fb8", (_, v) => [0, 0, dirt[0] + (dirt[1] - dirt[0]) * v, shade[0] + (shade[1] - shade[0]) * v]));
    part(floor, floor + 0.55, [1, 0], [0.25, 0]);
    part(floor + 0.55, under - 0.5, [0, 0], [0, 0]);
    part(under - 0.5, under + 0.2, [0, 0.3], [0, 0.75]);
    part(-under - 0.2, top, [0.35, 0], [0.2, 0]);
    box([u - 0.23, u + 0.23], [floor, floor + 0.022], [-0.235, 0.235], steel);
    for (const [du, dw] of [[-1, -1], [-1, 1], [1, -1], [1, 1]]) {
      const [x, y, z] = worldOf(u + du * 0.198, floor + 0.022, dw * 0.203);
      out.drum(x, z, [[y, 0.033], [y + 0.045, 0.033]], grey, 6);
      out.lid(x, y + 0.045, z, 0.033, grey, 6);
    }
    // A hatch with its frame, and screws in it.
    for (const side of [1, -1]) {
      const v = u === POLES[0] ? 1.75 : 1.2;
      const on = (w: number): Spot => (side > 0 ? [deep, deep + w] : [-deep - w, -deep]);
      box([u - 0.075, u + 0.075], [floor + v, floor + v + 0.26], on(0.012), paint("#1a66aa"));
      for (const dv of [0.025, 0.235]) box([u - 0.066, u - 0.052], [floor + v + dv - 0.007, floor + v + dv + 0.007], on(0.018), grey);
      for (const dv of [0.025, 0.235]) box([u + 0.052, u + 0.066], [floor + v + dv - 0.007, floor + v + dv + 0.007], on(0.018), grey);
    }
  }
  box([POLES[0] + half, POLES[1] - half], [bar, top], [-deep, deep], paint("#1d6fb8"));

  // The switch box and its pipe on the outer side of the left leg.
  const side = POLES[0] - half;
  box([side - 0.13, side], [floor + 0.62, floor + 1.06], [-0.11, 0.11], grey);
  box([side - 0.142, side - 0.13], [floor + 0.6, floor + 1.08], [-0.12, 0.12], paint("#989ea3"));
  const under = -1.57 + Math.abs(side - 0.04) * 0.4;
  const pipe = (v0: number, v1: number): void => out.tube([v0, v1].map((v) => worldOf(side - 0.045, v, 0)), 0.024, grey, 8);
  pipe(floor, floor + 0.62);
  pipe(floor + 1.06, under + 0.08);
  pipe(-under - 0.08, top - 0.1);
  for (const v of [floor + 0.3, floor + 1.5, floor + 2.2, floor + 2.75, 1.5, 2.2]) box([side - 0.08, side], [v, v + 0.03], [-0.035, 0.035], steel);

  const [c, s] = [Math.cos(0.96), Math.sin(0.96)];
  for (const u of POLES) {
    // The lamp's own axes: across, along its beam, and square to both.
    const lamp = (x: number, y: number, z: number): Point3 => worldOf(u + x, ground + 0.24 + y * s + z * c, FOOT.lamp - y * c + z * s);
    const body = (r0: number, y0: number, r1: number, y1: number): void =>
      out.loft([[r0, y0], [r1, y1]].map(([r, y]) => Array.from({ length: 12 }, (_, i): Point3 => lamp(Math.cos((i / 12) * TAU) * r, y, -Math.sin((i / 12) * TAU) * r))), steel);
    body(0.001, -0.17, 0.06, -0.17);
    body(0.06, -0.17, 0.12, -0.08);
    body(0.12, -0.08, 0.13, 0.1);
    body(0.13, 0.1, 0.116, 0.1);
    const face = Array.from({ length: 12 }, (_, i) => lamp(Math.cos((i / 12) * TAU) * 0.116, 0.1, -Math.sin((i / 12) * TAU) * 0.116));
    out.face(face, { color: new Color("#f4ead0"), kind: PART.lamp }, face.map(() => [0, 0]));
    const deepAt: Spot = [FOOT.lamp - 0.02, FOOT.lamp + 0.06];
    box([u - 0.165, u + 0.165], [ground, ground + 0.05], deepAt, steel);
    for (const x of [u - 0.15, u + 0.15]) box([x - 0.015, x + 0.015], [ground, ground + 0.28], deepAt, steel);
  }
}
