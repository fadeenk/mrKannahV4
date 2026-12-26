import { BufferGeometry, Float32BufferAttribute, LatheGeometry, MathUtils, Vector2, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * The trophy, metres from the middle of its foot: a cup of five leaves that turn as they rise, for the five goals. It
 * stands on a small ball, and that on a dark base with five sides. The front looks to -Z, into the room.
 */

const FIVE = 5;
const TAU = Math.PI * 2;
/** The dark base: half its width at the corners, and the heights of its two steps. */
const BASE = { wide: 0.065, step: 0.054, low: 0.02, high: 0.058 } as const;
const BALL = { y: 0.122, r: 0.0215 } as const;
/** The dark ball that shows between the faces: small enough to stay under their flat middles. */
const SEAM = 0.92;
const CUP = { from: 0.15, lip: 0.386, deep: 0.186 } as const;
/** Columns of the cup's mesh: a multiple of ten puts one on each crease. */
const AROUND = 120;

export type TrophyShape = Record<"gold" | "dark", BufferGeometry>;

/** A surface over u and v from 0 to 1. The normals come from the surface itself, so that its seam does not show. */
function skin(rows: number, columns: number, at: (u: number, v: number, out: Vector3) => Vector3, inward = false): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const [p, a, b, c, d] = [0, 1, 2, 3, 4].map(() => new Vector3());
  const e = 1e-3;
  for (let r = 0; r <= rows; r++)
    for (let k = 0; k <= columns; k++) {
      const [u, v] = [k / columns, r / rows];
      at(u, v, p).toArray(position, position.length);
      at(u + e, v, a).sub(at(u - e, v, b));
      at(u, Math.min(1, v + e), c).sub(at(u, Math.max(0, v - e), d));
      const n = a.cross(c).normalize().multiplyScalar(inward ? -1 : 1);
      n.toArray(normal, normal.length);
    }
  for (let r = 0; r < rows; r++)
    for (let k = 0; k < columns; k++) {
      const i = r * (columns + 1) + k;
      const [i1, up, up1] = [i + 1, i + columns + 1, i + columns + 2];
      index.push(...(inward ? [i, up, i1, i1, up, up1] : [i, i1, up, i1, up1, up]));
    }
  return shape(position, normal, index);
}

function shape(position: number[], normal: number[], index?: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new Float32BufferAttribute(normal, 3));
  g.setIndex(index ?? Array.from({ length: position.length / 3 }, (_, i) => i));
  return g;
}

/** Flat faces, each with a normal of its own. `points` go round against the clock as seen from outside. */
function faces(list: readonly (readonly Vector3[])[]): BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const [a, b] = [new Vector3(), new Vector3()];
  for (const points of list)
    for (let i = 1; i + 1 < points.length; i++) {
      const n = a.subVectors(points[i], points[0]).cross(b.subVectors(points[i + 1], points[0])).normalize();
      for (const p of [points[0], points[i], points[i + 1]]) {
        p.toArray(position, position.length);
        n.toArray(normal, normal.length);
      }
    }
  return shape(position, normal);
}

const turned = (outline: readonly (readonly [number, number])[], sides = 64): BufferGeometry => {
  const g = new LatheGeometry(outline.map(([r, y]) => new Vector2(r, y)), sides);
  g.deleteAttribute("uv");
  return g;
};

/** How full a leaf is at this angle: 1 in its middle, 0 in the crease to the next one. */
const leaf = (angle: number): number => Math.abs(Math.cos((angle * FIVE) / 2));

/**
 * The cup's wall, `u` once around it and `v` from its stem to its lip. `thick` moves it inward, metres. `u` turns with
 * the leaves, so that each crease is one line of the mesh.
 */
function cup(u: number, v: number, thick: number, out: Vector3): Vector3 {
  const own = u * TAU;
  // The leaves turn by most of their own width on the way up, and open at the lip.
  const angle = own - 0.95 * v ** 1.25;
  const full = leaf(own);
  const wide = 0.011 + 0.0555 * MathUtils.smoothstep(v, -0.12, 0.72) + 0.0085 * v ** 5;
  const crease = 0.3 * MathUtils.smoothstep(v, 0.02, 0.5) * (1 - 0.35 * v);
  const r = wide * (1 - crease * (1 - full) ** 1.6) - thick;
  const lip = CUP.lip + 0.012 * full ** 0.8;
  return out.set(Math.sin(angle) * r, MathUtils.lerp(CUP.from, lip, v), Math.cos(angle) * r);
}

/** The corners of a base with five sides and round edges, front face to -Z. */
function pentagon(corner: number, round: number, y: number): Vector3[] {
  const points: Vector3[] = [];
  const steps = 5;
  for (let i = 0; i < FIVE; i++) {
    const middle = Math.PI + ((i + 0.5) * TAU) / FIVE;
    const inside = corner - round / Math.cos(Math.PI / FIVE);
    for (let s = 0; s <= steps; s++) {
      const a = middle + ((s / steps - 0.5) * TAU) / FIVE;
      points.push(new Vector3(Math.sin(middle) * inside + Math.sin(a) * round, y, Math.cos(middle) * inside + Math.cos(a) * round));
    }
  }
  return points;
}

/** A prism with five sides and a small slope along its top edge. */
function step(corner: number, from: number, to: number): BufferGeometry {
  const slope = 0.0022;
  const rings = [pentagon(corner, 0.009, from), pentagon(corner, 0.009, to - slope), pentagon(corner - slope, 0.008, to)];
  const list: Vector3[][] = [rings[2]];
  for (let k = 0; k < 2; k++)
    rings[k].forEach((p, i, ring) => {
      const n = (i + 1) % ring.length;
      list.push([p, ring[n], rings[k + 1][n], rings[k + 1][i]]);
    });
  return faces(list);
}

/** The faces of a soccer ball, each a little smaller than its place, so that seams stay between them. */
function ballFaces(): BufferGeometry {
  const golden = (1 + Math.sqrt(5)) / 2;
  const tips: Vector3[] = [];
  for (const a of [-1, 1]) for (const b of [-golden, golden]) tips.push(new Vector3(0, a, b), new Vector3(a, b, 0), new Vector3(b, 0, a));
  const near = (p: Vector3): Vector3[] => tips.filter((q) => q !== p && p.distanceTo(q) < 2.01);
  const list: Vector3[][] = [];
  const add = (corners: Vector3[]): void => {
    const middle = corners.reduce((sum, p) => sum.add(p), new Vector3()).divideScalar(corners.length);
    const out = middle.clone().normalize();
    const side = corners[0].clone().sub(middle).normalize();
    const across = new Vector3().crossVectors(out, side);
    const angle = (p: Vector3): number => Math.atan2(p.clone().sub(middle).dot(across), p.clone().sub(middle).dot(side));
    const ring = [...corners].sort((a, b) => angle(a) - angle(b));
    const on = (p: Vector3, size: number, r: number): Vector3 => p.clone().lerp(middle, 1 - size).setLength(r).add(new Vector3(0, BALL.y, 0));
    const top = ring.map((p) => on(p, 0.8, BALL.r));
    const foot = ring.map((p) => on(p, 0.93, BALL.r * 0.955));
    list.push(top);
    ring.forEach((_, i) => {
      const n = (i + 1) % ring.length;
      list.push([foot[i], foot[n], top[n], top[i]]);
    });
  };
  for (const p of tips) add(near(p).map((q) => p.clone().lerp(q, 1 / 3)));
  for (const [i, p] of tips.entries())
    for (const [k, q] of tips.entries())
      for (const [m, s] of tips.entries())
        if (i < k && k < m && near(p).includes(q) && near(q).includes(s) && near(s).includes(p))
          add([[p, q], [q, p], [q, s], [s, q], [s, p], [p, s]].map(([a, b]) => a.clone().lerp(b, 1 / 3)));
  return faces(list);
}

type Stroke = readonly (readonly [number, number])[];
/** Part of an oval, from one angle to another, degrees; 0 is to the right. */
const arc = (x: number, y: number, rx: number, ry: number, from: number, to: number): Stroke =>
  Array.from({ length: 13 }, (_, i) => {
    const a = MathUtils.degToRad(MathUtils.lerp(from, to, i / 12));
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] as const;
  });

/** The letters on the plate as lines in a field of 1 high: how wide each is, and its strokes. */
const LETTERS: Record<string, readonly [wide: number, strokes: readonly Stroke[]]> = {
  "5": [0.58, [[[0.54, 1], [0.1, 1], [0.06, 0.55], ...arc(0.27, 0.32, 0.29, 0.32, 128, -140)]]],
  G: [0.78, [[...arc(0.4, 0.5, 0.4, 0.5, 42, 360), [0.45, 0.5]]]],
  O: [0.84, [arc(0.42, 0.5, 0.42, 0.5, 0, 360)]],
  A: [0.8, [[[0, 0], [0.4, 1], [0.8, 0]], [[0.15, 0.36], [0.65, 0.36]]]],
  L: [0.52, [[[0, 1], [0, 0], [0.52, 0]]]],
  S: [0.62, [[...arc(0.31, 0.745, 0.28, 0.255, 35, 270), ...arc(0.31, 0.245, 0.3, 0.245, 90, -145)]]],
  " ": [0.34, []],
};

/** Letters as flat dark lines on the front, with their middle at height `y`. */
function words(text: string, high: number, y: number, z: number): BufferGeometry {
  const gap = 0.24;
  const thick = 0.15 * high;
  const all = [...text].map((letter) => LETTERS[letter]);
  const long = all.reduce((sum, [wide]) => sum + wide + gap, -gap) * high;
  const list: Vector3[][] = [];
  // Who stands before the front, which looks to -Z, has +X on the left.
  let left = long / 2;
  for (const [wide, strokes] of all) {
    for (const stroke of strokes) {
      const p = stroke.map(([a, b]) => new Vector2(left - a * high, y + (b - 0.5) * high));
      const sides = p.map((here, i) => {
        const before = here.clone().sub(p[Math.max(0, i - 1)]).normalize();
        const after = p[Math.min(p.length - 1, i + 1)].clone().sub(here).normalize();
        const way = before.clone().add(after).normalize();
        const along = i === 0 ? after : before;
        const out = thick / 2 / Math.max(0.5, Math.abs(way.dot(along)));
        return [-1, 1].map((s) => new Vector3(here.x - way.y * out * s, here.y + way.x * out * s, z));
      });
      for (let i = 0; i + 1 < sides.length; i++) list.push([sides[i][0], sides[i][1], sides[i + 1][1], sides[i + 1][0]]);
    }
    left -= (wide + gap) * high;
  }
  return faces(list);
}

/** The gold plate on the front of the upper step. */
function plate(): BufferGeometry {
  const z = -BASE.step * Math.cos(Math.PI / FIVE);
  const [w, h, thick] = [0.0245, 0.0125, 0.0012];
  const y = (BASE.low + BASE.high) / 2;
  const ring = (grow: number, at: number): Vector3[] =>
    [[1, -1], [-1, -1], [-1, 1], [1, 1]].map(([a, b]) => new Vector3(a * (w - grow), y + b * (h - grow), at));
  const [low, high] = [ring(0, z + 0.0005), ring(0.0008, z - thick)];
  return faces([high, ...low.map((p, i) => [p, low[(i + 1) % 4], high[(i + 1) % 4], high[i]])]);
}

export function trophyShape(): TrophyShape {
  const y = (BASE.low + BASE.high) / 2;
  const front = -BASE.step * Math.cos(Math.PI / FIVE) - 0.0014;
  const gold = [
    plate(),
    // The foot spreads over the base, and carries the ball.
    turned([
      [0.0475, BASE.high],
      [0.0475, BASE.high + 0.0022],
      [0.0455, BASE.high + 0.0036],
      [0.034, BASE.high + 0.006],
      [0.0225, BASE.high + 0.012],
      [0.0145, BASE.high + 0.0215],
      [0.0118, BASE.high + 0.032],
      [0.0118, BASE.high + 0.036],
      [0.0148, BASE.high + 0.0385],
      [0.0148, BASE.high + 0.0425],
      [0.0095, BASE.high + 0.0455],
    ]),
    ballFaces(),
    turned([
      [0.0095, BALL.y + BALL.r - 0.004],
      [0.0148, BALL.y + BALL.r],
      [0.0148, BALL.y + BALL.r + 0.004],
      [0.0112, BALL.y + BALL.r + 0.007],
      [0.0108, CUP.from + 0.002],
    ]),
    skin(40, AROUND, (u, v, out) => cup(u, v, 0, out)),
    skin(3, AROUND, (u, v, out) => cup(u, 1, v * 0.0022, out).setY(out.y + Math.sin(v * Math.PI) * 0.0009)),
    skin(16, AROUND, (u, v, out) => cup(u, MathUtils.lerp((CUP.deep - CUP.from) / (CUP.lip - CUP.from), 1, v), 0.0022, out), true),
    // The bottom of the cup, seen from above.
    turned([
      [0.023, CUP.deep + 0.002],
      [0.0001, CUP.deep - 0.003],
    ]),
  ];
  const dark = [
    step(BASE.wide, 0, BASE.low),
    step(BASE.step, BASE.low, BASE.high),
    turned([[0.0001, BALL.y - BALL.r * SEAM], ...Array.from({ length: 9 }, (_, i) => {
      const a = MathUtils.lerp(-Math.PI / 2, Math.PI / 2, (i + 1) / 10);
      return [Math.cos(a) * BALL.r * SEAM, BALL.y + Math.sin(a) * BALL.r * SEAM] as const;
    }), [0.0001, BALL.y + BALL.r * SEAM]], 24),
    words("5 GOALS", 0.0071, y, front),
  ];
  const made: TrophyShape = { gold: mergeGeometries(gold), dark: mergeGeometries(dark) };
  for (const g of [...gold, ...dark]) g.dispose();
  return made;
}
