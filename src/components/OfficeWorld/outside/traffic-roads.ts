/**
 * The roads of the quarter: what the ground paints, the houses keep free and the traffic drives on. Plain numbers
 * without three, so that the traffic's tests run without a page. The "boulevard" is the one road that runs away from
 * the balcony; the streets along X cross it.
 */

import { STREET_Y } from "./layout.ts";

export { STREET_Y };

/** The street grid: middle of the boulevard and of the street before the house, and metres to the next ones. */
export const GRID = { x: -8, z: 14, dx: 154, dz: 78, boulevard: 10.5, avenue: 7, street: 7, walk: 1.5 } as const;

/** One half of a road, metres from its middle: the two lanes, the dashes between them and the line at their side. */
export type Lanes = { half: number; inner: number; outer: number; dash: number; side: number };
export const LANES = {
  boulevard: { half: GRID.boulevard, inner: 4.9, outer: 8.3, dash: 6.6, side: 10.1 },
  avenue: { half: GRID.avenue, inner: 1.85, outer: 5, dash: 3.42, side: 6.62 },
  street: { half: GRID.street, inner: 1.85, outer: 5, dash: 3.42, side: 6.62 },
} as const satisfies Record<string, Lanes>;

/** Half the width of the planted island in the middle of the road: room for the two legs of the welcome sign and ground around them. */
export const MEDIAN = 3;
/** Metres from the edge of the crossing road to the stop line, and the zebra before it. */
export const STOP = 4.4;
export const ZEBRA = { from: 0.7, to: 3.6 } as const;
/** Radius of the kerb at each corner. */
export const CORNER = 3;
/** The island: half its width, the radius of its corners, and metres from the edge of a crossing road to its tip. */
export const ISLAND = { half: MEDIAN, round: 2.5, from: STOP + 0.9 } as const;

/** Headings: 0 is +X, 1 is +Z, 2 is -X, 3 is -Z. A right turn adds one. */
export type Heading = 0 | 1 | 2 | 3;
export const AHEAD: readonly (readonly [number, number])[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
];
export const turned = (heading: Heading, by: number): Heading => (((heading + by) % 4) + 4) % 4 as Heading;

const lanesOf = (i: number, heading: Heading): Lanes => (heading % 2 === 0 ? LANES.street : i === 0 ? LANES.boulevard : LANES.avenue);
/** Metres from the middle of a junction to the stop line of someone who comes with this heading. */
const reachOf = (i: number, heading: Heading): number => (heading % 2 === 0 ? (i === 0 ? GRID.boulevard : GRID.avenue) : GRID.street) + STOP;

export type Point = { x: number; z: number };

/** A stretch that cars drive along in one direction. A curve has a table of points, `STEP` apart. */
export type Link = {
  id: number;
  length: number;
  heading: Heading;
  x: number;
  z: number;
  dx: number;
  dz: number;
  table: Float32Array | null;
};
export type Lane = Link & {
  kind: "lane";
  /** 0 beside the middle of the road, 1 beside the kerb. */
  row: 0 | 1;
  /** The junction it leads to, and the ways on from there. None: cars leave the map at its end. */
  to: Junction | null;
  ways: Way[];
  /** Cars enter the map at its start. */
  entry: boolean;
  /** Its open end lies far out in plain view, in the haze, and not behind houses. */
  far: boolean;
};
/** Where the paths of two ways come too close: from and to on this one, and on the other. */
export type Clash = { with: Way; a0: number; a1: number; b0: number; b1: number; sameLight: boolean };
export type Way = Link & {
  kind: "way";
  from: Lane;
  into: Lane;
  /** -1 left, 0 straight on, 1 right. */
  turn: -1 | 0 | 1;
  clashes: Clash[];
  /** Other ways out of the same lane, and how far along each a car is still in the way of this one. */
  forks: { way: Way; until: number }[];
  /** Where someone who turns left waits for the cars that come toward him. */
  wait: number;
};
export type Junction = Point & {
  i: number;
  j: number;
  /** Seconds of green along Z in a cycle, and how far the cycle is ahead of the clock. */
  green: number;
  offset: number;
  ways: Way[];
};
export type Roads = { junctions: Junction[]; lanes: Lane[]; ways: Way[] };

/** Seconds of a traffic light. */
export const LIGHT = { cycle: 50, amber: 3, clear: 2 } as const;

export type Signal = "green" | "amber" | "red";

/** What a light shows to someone who drives along X (axis 0) or Z (axis 1). */
export function signalAt({ green, offset }: Junction, axis: number, clock: number): Signal {
  const at = (((clock + offset) % LIGHT.cycle) + LIGHT.cycle) % LIGHT.cycle;
  const into = axis === 1 ? at : at - green - LIGHT.amber - LIGHT.clear;
  const long = axis === 1 ? green : LIGHT.cycle - green - 2 * (LIGHT.amber + LIGHT.clear);
  if (into < 0 || into >= long + LIGHT.amber) return "red";
  return into < long ? "green" : "amber";
}

/** Metres from a place to the asphalt that cars drive on; below zero on it. The island, pavements and yards are above zero. */
export function pastAsphalt(x: number, z: number): number {
  const j = Math.max(0, Math.min(LAST_STREET, Math.round((z - GRID.z) / GRID.dz)));
  const v = Math.abs(z - GRID.z - j * GRID.dz) - GRID.street;
  const off = Math.abs(x - GRID.x);
  const u = off - GRID.boulevard;
  const beyond = Math.max(GRID.z - GRID.street - z, z - GRID.z - LAST_STREET * GRID.dz - GRID.street);
  const bend = u > 0 && v > 0 && beyond < 0 ? CORNER - Math.hypot(Math.max(CORNER - u, 0), Math.max(CORNER - v, 0)) : Infinity;
  const { half, round, from } = ISLAND;
  const [a, b] = [off - half + round, from + round - v];
  const toIsland = Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - round;
  return Math.max(Math.min(Math.max(u, beyond), v, bend), -toIsland);
}

/** Metres between the points of a curve. */
export const STEP = 0.4;
/** Two paths nearer than this do not leave room for two cars side by side. */
const TOO_CLOSE = 2.65;

/** The road ends at this street, at the foot of the row. */
export const LAST_STREET = 4;
/** Junctions with cars lie along the road alone. */
const LAST = { j: LAST_STREET, i: 0 } as const;
const isBusy = (i: number, j: number): boolean => i === 0 && j >= 0 && j <= LAST.j;
/** Seconds of green along Z at a junction, and how far its cycle is ahead of the clock. */
const planOf = (i: number, j: number): { green: number; offset: number } => ({
  // The road carries the most, and gets the longer green where it goes on.
  green: j === 0 || j === LAST.j ? 19 : 24,
  offset: i === 0 ? 0 : 3,
});
/** No road here: it runs from the street before the house to the foot of the row. */
const isGone = (i: number, j: number): boolean => i === 0 && (j < 0 || j > LAST.j);
/** How far out the lanes of the first and the last street go. */
const EDGE = 372;

/** Place on a link, `s` metres along it. Before its start and after its end it goes straight on. */
export function pointOn(link: Link, s: number, out: Point): Point {
  const { table } = link;
  if (!table || s <= 0) {
    out.x = link.x + link.dx * s;
    out.z = link.z + link.dz * s;
    return out;
  }
  const last = table.length / 2 - 1;
  const at = (s / link.length) * last;
  const k = Math.min(last - 1, Math.floor(at));
  const t = at - k;
  out.x = table[k * 2] + (table[k * 2 + 2] - table[k * 2]) * t;
  out.z = table[k * 2 + 1] + (table[k * 2 + 3] - table[k * 2 + 1]) * t;
  return out;
}

/** A turn as people drive it: straight up to it, then a curve that begins and ends softly. */
function curve(from: Point, h0: Heading, to: Point, h1: Heading): { table: Float32Array; length: number } {
  const [ax, az] = AHEAD[h0];
  const [bx, bz] = AHEAD[h1];
  const toCorner = (to.x - from.x) * ax + (to.z - from.z) * az;
  const fromCorner = (to.x - from.x) * bx + (to.z - from.z) * bz;
  const reach = Math.min(toCorner, fromCorner);
  const corner = { x: from.x + ax * toCorner, z: from.z + az * toCorner };
  const p0 = { x: corner.x - ax * reach, z: corner.z - az * reach };
  const p3 = { x: corner.x + bx * reach, z: corner.z + bz * reach };
  const pull = 0.6 * reach;
  const fine: Point[] = [from];
  for (let k = 0; k <= 200; k++) {
    const t = k / 200;
    const u = 1 - t;
    const [w0, w1, w2, w3] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
    fine.push({
      x: w0 * p0.x + w1 * (p0.x + ax * pull) + w2 * (p3.x - bx * pull) + w3 * p3.x,
      z: w0 * p0.z + w1 * (p0.z + az * pull) + w2 * (p3.z - bz * pull) + w3 * p3.z,
    });
  }
  fine.push(to);
  const run = [0];
  for (let k = 1; k < fine.length; k++) run.push(run[k - 1] + Math.hypot(fine[k].x - fine[k - 1].x, fine[k].z - fine[k - 1].z));
  const length = run[run.length - 1];
  const count = Math.ceil(length / STEP);
  const table = new Float32Array((count + 1) * 2);
  for (let n = 0, k = 1; n <= count; n++) {
    const at = (n / count) * length;
    while (k < run.length - 1 && run[k] < at) k++;
    const t = (at - run[k - 1]) / Math.max(1e-6, run[k] - run[k - 1]);
    table[n * 2] = fine[k - 1].x + (fine[k].x - fine[k - 1].x) * t;
    table[n * 2 + 1] = fine[k - 1].z + (fine[k].z - fine[k - 1].z) * t;
  }
  return { table, length };
}

/** First and last place on `a` that lies nearer than `TOO_CLOSE` to `b`. */
function nearness(a: Way, b: Way): [number, number] | null {
  const p = { x: 0, z: 0 };
  const q = { x: 0, z: 0 };
  let from = Infinity;
  let to = -Infinity;
  for (let s = 0; s <= a.length; s += 0.3) {
    pointOn(a, s, p);
    for (let r = 0; r <= b.length; r += 0.5) {
      pointOn(b, r, q);
      if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 < TOO_CLOSE ** 2) {
        from = Math.min(from, s);
        to = s;
        break;
      }
    }
  }
  return to < 0 ? null : [from, to];
}

/** The map of all lanes and of the ways across the junctions, with where they cross. */
export function buildRoads(): Roads {
  const junctions: Junction[] = [];
  const lanes: Lane[] = [];
  const ways: Way[] = [];
  let id = 0;
  const find = new Map<string, Junction>();
  for (let j = 0; j <= LAST.j; j++)
    for (let i = -LAST.i; i <= LAST.i; i++) {
      if (!isBusy(i, j)) continue;
      const junction: Junction = { i, j, x: GRID.x + i * GRID.dx, z: GRID.z + j * GRID.dz, ...planOf(i, j), ways: [] };
      junctions.push(junction);
      find.set(`${i},${j}`, junction);
    }

  /** Lanes that arrive at a junction and that leave it, by heading and row. */
  const arriving = new Map<string, Lane>();
  const leaving = new Map<string, Lane>();
  const key = (i: number, j: number, heading: Heading, row: number): string => `${i},${j},${heading},${row}`;
  const along = (heading: Heading, i: number, from: Point, row: 0 | 1): Point => {
    const [rx, rz] = AHEAD[turned(heading, 1)];
    const off = lanesOf(i, heading)[row === 0 ? "inner" : "outer"];
    return { x: from.x + rx * off, z: from.z + rz * off };
  };
  const addLane = (i: number, j: number, heading: Heading, row: 0 | 1, out: boolean): Lane => {
    const [ax, az] = AHEAD[heading];
    const [ni, nj] = out ? [i + ax, j + az] : [i - ax, j - az];
    const here = { x: GRID.x + i * GRID.dx, z: GRID.z + j * GRID.dz };
    const there = { x: GRID.x + ni * GRID.dx, z: GRID.z + nj * GRID.dz };
    const busy = isBusy(ni, nj);
    const far = !busy && (j === 0 || j === LAST.j) && Math.abs(ni) > LAST.i;
    const [a, b] = out ? [here, there] : [there, here];
    const [ia, ib] = out ? [i, ni] : [ni, i];
    // A lane to nowhere ends where the next junction would begin; the far ones go on to the edge of the city.
    let length = Math.abs(b.x - a.x) + Math.abs(b.z - a.z) - reachOf(ia, heading) - reachOf(ib, heading);
    if (far) length = EDGE - Math.abs(heading % 2 === 0 ? here.x : here.z) - reachOf(i, heading);
    const mid = along(heading, i, here, row);
    const reach = reachOf(i, heading) + (out ? 0 : length);
    const sign = out ? 1 : -1;
    const lane: Lane = {
      kind: "lane",
      id: id++,
      length,
      heading,
      x: mid.x + ax * reach * sign,
      z: mid.z + az * reach * sign,
      dx: ax,
      dz: az,
      table: null,
      row,
      to: out ? (find.get(`${ni},${nj}`) ?? null) : (find.get(`${i},${j}`) ?? null),
      ways: [],
      entry: !out,
      far,
    };
    lanes.push(lane);
    if (lane.to) arriving.set(key(lane.to.i, lane.to.j, heading, row), lane);
    if (out) leaving.set(key(i, j, heading, row), lane);
    return lane;
  };
  for (const { i, j } of junctions)
    for (const heading of [0, 1, 2, 3] as const) {
      const [ax, az] = AHEAD[heading];
      for (const row of [0, 1] as const) {
        if (!isGone(i + ax, j + az)) addLane(i, j, heading, row, true);
        if (!isGone(i - ax, j - az) && !isBusy(i - ax, j - az)) addLane(i, j, heading, row, false);
      }
    }

  const nearBy = new Map<string, Map<string, [number, number] | null>>();
  for (const junction of junctions) {
    const { i, j } = junction;
    for (const heading of [0, 1, 2, 3] as const)
      for (const row of [0, 1] as const) {
        const from = arriving.get(key(i, j, heading, row));
        if (!from) continue;
        for (const turn of [0, row === 0 ? -1 : 1] as const) {
          const into = leaving.get(key(i, j, turned(heading, turn), row));
          if (!into) continue;
          const start = { x: from.x + from.dx * from.length, z: from.z + from.dz * from.length };
          const bent = turn === 0 ? null : curve(start, heading, into, into.heading);
          const way: Way = {
            kind: "way",
            id: id++,
            length: bent ? bent.length : Math.abs(into.x - start.x) + Math.abs(into.z - start.z),
            heading,
            ...start,
            dx: from.dx,
            dz: from.dz,
            table: bent ? bent.table : null,
            from,
            into,
            turn,
            clashes: [],
            forks: [],
            wait: Infinity,
          };
          from.ways.push(way);
          junction.ways.push(way);
          ways.push(way);
        }
      }
    // Junctions with roads of the same width are alike.
    const shape = `${i === 0},${j === 0},${j === LAST.j}`;
    const known = nearBy.get(shape) ?? new Map<string, [number, number] | null>();
    nearBy.set(shape, known);
    const near = (a: Way, b: Way): [number, number] | null => {
      const pair = `${a.heading}${a.from.row}${a.turn},${b.heading}${b.from.row}${b.turn}`;
      const found = known.has(pair) ? known.get(pair) : nearness(a, b);
      known.set(pair, found ?? null);
      return found ?? null;
    };
    for (const a of junction.ways)
      for (const b of junction.ways) {
        if (a === b) continue;
        const [mine, other] = [near(a, b), near(b, a)];
        if (!mine || !other) continue;
        if (a.from === b.from) {
          a.forks.push({ way: b, until: other[1] });
          continue;
        }
        const [b0, b1] = other;
        const sameLight = a.heading % 2 === b.heading % 2;
        a.clashes.push({ with: b, a0: mine[0], a1: mine[1], b0, b1, sameLight });
        if (sameLight && a.turn === -1) a.wait = Math.min(a.wait, mine[0] - 0.4);
      }
  }
  return { junctions, lanes, ways };
}

/** A pole at the far right corner for the cars that come with `heading`, with one light over each of their lanes. */
export type SignalPost = Point & { heading: Heading; green: number; offset: number; heads: Point[] };

/** Metres above the street of the arm, and of the red, amber and green lamp that hang from it. */
export const SIGNAL = { arm: 6.1, lamps: [5.9, 5.55, 5.2], past: 1.5 } as const;

/** The traffic lights that one can see from the house. */
export function signalPosts(farthest = 340): SignalPost[] {
  const posts: SignalPost[] = [];
  for (let j = 0; j <= LAST.j; j++)
    for (let i = -LAST.i; i <= LAST.i; i++) {
      const middle = { x: GRID.x + i * GRID.dx, z: GRID.z + j * GRID.dz };
      if (!isBusy(i, j) || Math.hypot(middle.x, middle.z) > farthest) continue;
      for (const heading of [0, 1, 2, 3] as const) {
        const [ax, az] = AHEAD[heading];
        if (isGone(i - ax, j - az)) continue;
        const [rx, rz] = AHEAD[turned(heading, 1)];
        const own = lanesOf(i, heading);
        const ahead = lanesOf(i, turned(heading, 1)).half + SIGNAL.past;
        const at = (right: number): Point => ({ x: middle.x + ax * ahead + rx * right, z: middle.z + az * ahead + rz * right });
        posts.push({ ...at(own.half + SIGNAL.past), heading, ...planOf(i, j), heads: [at(own.outer), at(own.inner)] });
      }
    }
  return posts;
}

/**
 * Street lamps: metres from one to the next along both kerbs of the road, and along the one kerb of a quiet street
 * that lies toward the row. Their heads hang over the road.
 */
export const LAMP = { gap: { road: 36, quiet: 48 }, over: 1.9, high: 9.4, shift: 5, across: 20, cross: 50, coolFrom: 0.3 } as const;
/** Every road has its number, and some have cooler lamps than others. */
export const isCool = (road: number): boolean => (road * 0.37) % 1 >= LAMP.coolFrom;

/** A place where a car stands. */
export type Bay = Point & { heading: Heading };
