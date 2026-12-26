import { Color } from "three";
import type { KeyWriter, Skin } from "./key-writer.ts";
import { RAIL_EYE, STREET_Y, type Stand } from "./layout.ts";
import type { Point3 } from "./shape-writer.ts";

/** Height that the metres of this file belong to: half of the famous old iron tower, whose levels are published. */
export const TOWER_HIGH = 164.6;

/** What the lattice's draw holds. `lattice`: `cell` counts panels across and up and gives their size in drawn metres, `arm` how many there are and how strong the bars. */
export const LACE = { lattice: 0, solid: 1, windows: 2, cable: 3 } as const;

/** The outline of the tower: height, half its width, and the width of one leg there. */
const OUTLINE = [
  [0, 31.2, 12.5],
  [7, 27, 11.9],
  [14, 23.4, 11],
  [21, 20.4, 10.2],
  [28.8, 17.7, 9.2],
  [38, 14.8, 8.2],
  [48, 12.3, 7.3],
  [57.8, 10.3, 6.6],
  [68, 8.2, 8.2],
  [80, 6.55, 6.55],
  [94, 5.2, 5.2],
  [112, 3.95, 3.95],
  [137, 2.85, 2.85],
] as const;
/** Platforms, and the height from which the four legs are one shaft. */
const FIRST = 28.8;
const SECOND = 57.8;

const IRON = new Color("#7e746a");
const lit = (hex: string, strength: number): Color => new Color(hex).multiplyScalar(strength);

/** Half the width of the tower at a height. */
function halfAt(y: number): number {
  const i = Math.max(1, OUTLINE.findIndex(([h]) => h >= y));
  const [[y0, w0], [y1, w1]] = [OUTLINE[i - 1], OUTLINE[i]];
  return w0 + ((w1 - w0) * (y - y0)) / (y1 - y0);
}

/**
 * The iron tower, from its foot to its tip and in each part from the far faces to the near ones, because clear faces
 * must be drawn in that order. The rail and the camera of the fountain show both see the same two sides of it.
 */
export function latticeTower(out: KeyWriter, { x, z, high }: Stand): void {
  const size = high / TOWER_HIGH;
  const at = (px: number, y: number, pz: number): Point3 => [x + px * size, STREET_Y + y * size, z + pz * size];
  /** Toward the middle of the row: the side of the tower that both cameras see. */
  const near = Math.sign(RAIL_EYE[0] - x);

  let faces = 0;
  /** A face with bars in it. Its corners run around it from its left foot; `n` counts panels across and up. */
  const lace = (corners: readonly [Point3, Point3, Point3, Point3], n: readonly [number, number], strong = 1, v0 = 0): void => {
    const long = (a: Point3, b: Point3): number => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const wide = (long(corners[0], corners[1]) + long(corners[3], corners[2])) / 2 / n[0];
    const tall = (long(corners[0], corners[3]) + long(corners[1], corners[2])) / 2 / n[1];
    faces += 1;
    // The number of the face, so that no two of them glitter alike.
    const skin: Skin = { color: IRON, glow: new Color(faces, 0, 0), kind: LACE.lattice, arm: [n[0], n[1], strong], cell: (u, v) => [u * n[0], v0 + v * n[1], wide, tall] };
    out.face(corners, skin);
  };

  /** The four upright faces of a tapered block, far ones first. `half` and `inner` are its outlines below and above. */
  type Ends = readonly [low: number, top: number];
  const block = (sx: number, sz: number, y: Ends, outer: Ends, inner: Ends, n: readonly [number, number], strong = 1, v0 = 0): void => {
    const [[y0, y1], [o0, o1], [i0, i1]] = [y, outer, inner];
    const front = (o: Ends): void =>
      lace([at(sx * o0, y0, sz * o[0]), at(sx * i0, y0, sz * o[0]), at(sx * i1, y1, sz * o[1]), at(sx * o1, y1, sz * o[1])], n, strong, v0);
    const flank = (o: Ends): void =>
      lace([at(sx * o[0], y0, sz * o0), at(sx * o[0], y0, sz * i0), at(sx * o[1], y1, sz * i1), at(sx * o[1], y1, sz * o1)], n, strong, v0);
    // Along z the viewer stands at the low side, along x on the side `near`.
    front(sz > 0 ? outer : inner);
    flank(sx === near ? inner : outer);
    flank(sx === near ? outer : inner);
    front(sz > 0 ? inner : outer);
  };

  const legs = (from: number, to: number): void => {
    for (const sz of [1, -1])
      for (const sx of [-near, near]) {
        let v = 0;
        for (let i = 1; i < OUTLINE.length; i++) {
          const [[y0, w0, l0], [y1, w1, l1]] = [OUTLINE[i - 1], OUTLINE[i]];
          if (y0 < from || y1 > to) continue;
          const rows = Math.max(1, Math.round((y1 - y0) / ((l0 + l1) / 2)));
          block(sx, sz, [y0, y1], [w0, w1], [w0 - l0, w1 - l1], [1, rows], 1.25, v);
          v += rows;
        }
      }
  };

  const solid = (color: Color, glow?: Color): Skin => ({ color, glow, kind: LACE.solid });
  /** A square ring of walls that may lean, with a floor or a roof: its far walls first. */
  const walls = (y0: number, y1: number, h0: number, h1: number, skin: Skin): void => {
    const side = (n: number): void => {
      const [c, s] = [[1, 0], [0, 1], [-1, 0], [0, -1]][n];
      const turned = (a: number, y: number, h: number): Point3 => at(c * h - s * a, y, s * h + c * a);
      out.face([turned(h0, y0, h0), turned(-h0, y0, h0), turned(-h1, y1, h1), turned(h1, y1, h1)], skin);
    };
    for (const n of near > 0 ? [1, 2, 0, 3] : [1, 0, 2, 3]) side(n);
  };
  const floor = (y: number, h: number, skin: Skin): void => out.face([at(h, y, h), at(h, y, -h), at(-h, y, -h), at(-h, y, h)], skin);

  /** A row of bars around the tower under a platform, on its far and then on its near sides. */
  const belt = (y0: number, y1: number, h0: number, h1: number, panels: number, sides: "far" | "near"): void => {
    const row = (sx: number, sz: number): void => {
      const p = (a: number, y: number, h: number): Point3 => (sz ? at(a, y, sz * h) : at(sx * h, y, a));
      lace([p(-h0, y0, h0), p(h0, y0, h0), p(h1, y1, h1), p(-h1, y1, h1)], [panels, 1], 0.72);
    };
    if (sides === "far") {
      row(0, 1);
      row(-near, 0);
    } else {
      row(near, 0);
      row(0, -1);
    }
  };

  /** The round arches between the legs: two rings with bars between them. */
  const arches = (sides: "far" | "near"): void => {
    const pieces = 18;
    const ring = (t: number, grow: number): readonly [number, number] => [Math.cos(t) * (14.4 + grow) * (1 + 0.1 * (1 - Math.sin(t))), 4.5 + Math.sin(t) * (17.4 + grow)];
    const arch = (sx: number, sz: number): void => {
      const p = ([a, y]: readonly [number, number]): Point3 => (sz ? at(a, y, sz * (halfAt(y) + 0.15)) : at(sx * (halfAt(y) + 0.15), y, a));
      for (let i = 0; i < pieces; i++) {
        const [t0, t1] = [(i / pieces) * Math.PI, ((i + 1) / pieces) * Math.PI];
        lace([p(ring(t0, 0)), p(ring(t0, 2.3)), p(ring(t1, 2.3)), p(ring(t1, 0))], [1, 1], 0.85);
      }
    };
    if (sides === "far") {
      arch(0, 1);
      arch(-near, 0);
    } else {
      arch(near, 0);
      arch(0, -1);
    }
  };

  // Below the first platform.
  belt(23, 27.4, 19.7, 18.3, 12, "far");
  arches("far");
  legs(0, FIRST);
  arches("near");
  belt(23, 27.4, 19.7, 18.3, 12, "near");

  /** A platform: a leaning cornice, a gallery of glass with people behind it, a roof with a rail. */
  const platform = (y: number, half: number, windows: number): void => {
    walls(y - 1.4, y, half - 1.6, half, solid(IRON, lit("#ff9a3c", 0.5)));
    floor(y, half, solid(IRON));
    walls(y, y + 2.3, half - 0.15, half - 0.15, { color: new Color("#23262b"), glow: lit("#ffb866", 1.5), kind: LACE.windows, cell: (u, v) => [u * windows, v, 0, 0] });
    walls(y + 2.3, y + 3, half + 0.15, half + 0.15, solid(IRON, lit("#ffc888", 1.25)));
    floor(y + 3, half + 0.15, solid(IRON, lit("#ffa14e", 0.3)));
  };
  platform(FIRST, 20, 26);
  belt(52.6, 56, 12, 11.2, 8, "far");
  legs(FIRST, SECOND);
  belt(52.6, 56, 12, 11.2, 8, "near");
  platform(SECOND, 12.2, 14);

  // The shaft: two columns of panels on each side, smaller ones toward the top.
  let v = 0;
  for (let i = 1; i < OUTLINE.length; i++) {
    const [[y0, w0], [y1, w1]] = [OUTLINE[i - 1], OUTLINE[i]];
    if (y0 < SECOND) continue;
    const rows = Math.max(2, Math.round((y1 - y0) / ((w0 + w1) / 2) / 0.92));
    block(near, 1, [y0, y1], [w0, w1], [-w0, -w1], [2, rows], 1.1, v);
    v += rows;
  }

  // The deck, its dome, the lantern and the pole with a red lamp.
  walls(135.2, 138.4, 2.9, 5.1, solid(IRON, lit("#ff9a3c", 0.7)));
  walls(138.4, 141.4, 5, 5, { color: new Color("#23262b"), glow: lit("#ffc27a", 1.9), kind: LACE.windows, cell: (u, w) => [u * 6, w, 0, 0] });
  walls(141.4, 142.2, 5.4, 5.4, solid(IRON, lit("#ffcf96", 1.5)));
  floor(142.2, 5.4, solid(IRON, lit("#ffa14e", 0.4)));
  const [cx, , cz] = at(0, 0, 0);
  const up = (y: number, r: number): readonly [number, number] => [STREET_Y + y * size, r * size];
  out.drum(cx, cz, [up(142.2, 3.7), up(145, 3.6), up(147.6, 2.9), up(149.4, 1.5)], solid(IRON, lit("#ffb060", 1.15)), 12);
  out.drum(cx, cz, [up(149.4, 1.35), up(152.4, 1.3), up(154.6, 0.55)], solid(IRON, lit("#ffe2b4", 2.1)), 10);
  out.drum(cx, cz, [up(154.6, 0.5), up(163.4, 0.42)], solid(IRON, lit("#ffc890", 0.7)), 6);
  out.ball(at(0, 164, 0), 0.62, solid(new Color("#a5342c"), lit("#ff2a1c", 3)), 8, 6);
}
