import { Vector3 } from "three";
import { WINDOW_GAP } from "../../../data/office-world.ts";
import { confine, fromHome, outdoors } from "../sim/airspace.ts";
import { Collider, type Solid } from "../sim/collider.ts";
import { DRONE_RADIUS } from "../sim/drone.ts";
import { netSheets } from "../sim/goal.ts";
import type { Crown } from "../sim/solids.ts";
import { openness, OpenRoutes } from "./open-route.ts";

/** Finds a way through the air of the room that the drone fits through, and rounds its corners. */

const CELL = 0.08;
/** Flat like the drone, but tall enough that no thin shelf hides between two cells. */
const SQUASH = 0.6;
/** Room the drone keeps where it can, and the least it goes through to leave or reach a tight spot. */
const EASY = DRONE_RADIUS + 0.024;
const TIGHT = DRONE_RADIUS + 0.004;
/** Something solid within these reaches makes the drone fly slowly, m/s. */
const CAREFUL = DRONE_RADIUS + 0.09;
const NARROW = DRONE_RADIUS + 0.045;
const CLOSE_SPEED = 1.2;
const NARROW_SPEED = 0.8;
const TIGHT_SPEED = 0.5;
/** How much longer a metre feels in a tight cell, and beside something solid. */
const TIGHT_COST = 6;
const BESIDE_COST = 1.7;
/** Over 1 the search goes straighter for the goal, and looks at fewer cells. */
const GREED = 1.25;
const MAX_CELLS = 16_000;
/** Room around the ball's middle that a route stays out of. */
const BALL_ROOM = 0.24;
const STEP = 0.04;
/** How far from a tight end the tight measure counts. */
const LEAVE = 0.18;
const MAX_CUT = 0.42;
/** Out in the open the curves are wide, and so is the one over the rail. */
const OPEN_CUT = 14;
const GATE_CUT = 2.2;
/** Metres between the points of a route: close at home, wider out in the open. */
const POINTS_APART = 0.03;
const OPEN_APART = 0.25;
/** Metres of free air that say something about the speed. */
const FAR_LOOK = 6;

const BLOCKED = 0;
const SNUG = 1;
const OPEN = 2;
type Air = typeof BLOCKED | typeof SNUG | typeof OPEN;

/** Whole-number cell coordinates packed into one number: 10 bits each, enough for 80 m. */
const key = (i: number, j: number, k: number): number => ((i + 512) << 20) | ((j + 512) << 10) | (k + 512);
const part = (packed: number, shift: number): number => ((packed >> shift) & 1023) - 512;

const NEIGHBOURS: readonly (readonly [number, number, number, number])[] = Array.from({ length: 27 }, (_, n) => {
  const i = (n % 3) - 1;
  const j = (Math.floor(n / 3) % 3) - 1;
  const k = Math.floor(n / 9) - 1;
  return [i, j, k, Math.hypot(i, j, k)] as const;
}).filter(([, , , far]) => far > 0);

const GAP = new Vector3(...WINDOW_GAP.min).add(new Vector3(...WINDOW_GAP.max)).multiplyScalar(0.5);
/** Before the rail, under the slab's edge: here the flights from the quarter come in, and here the small cells begin. */
const GATE = new Vector3(1.6, 1.8, 3.3);

const probe = new Vector3();
const moved = new Vector3();
const heading = new Vector3();

/** Smallest first. */
class Queue {
  private readonly items: number[] = [];
  private readonly costs: number[] = [];

  get size(): number {
    return this.items.length;
  }

  push(item: number, cost: number): void {
    const { items, costs } = this;
    let at = items.length;
    while (at > 0) {
      const up = (at - 1) >> 1;
      if (costs[up] <= cost) break;
      items[at] = items[up];
      costs[at] = costs[up];
      at = up;
    }
    items[at] = item;
    costs[at] = cost;
  }

  pop(): number {
    const { items, costs } = this;
    const first = items[0];
    const item = items.pop() as number;
    const cost = costs.pop() as number;
    if (items.length > 0) {
      let at = 0;
      for (;;) {
        let down = at * 2 + 1;
        if (down >= items.length) break;
        if (down + 1 < items.length && costs[down + 1] < costs[down]) down++;
        if (costs[down] >= cost) break;
        items[at] = items[down];
        costs[at] = costs[down];
        at = down;
      }
      items[at] = item;
      costs[at] = cost;
    }
    return first;
  }
}

export type Route = {
  /** Points a few centimetres apart, from the start to the goal. */
  points: Vector3[];
  /** The top speed at each point, m/s: slower where something solid is close. */
  limit: number[];
  /** How open the air is at each point: 0 at home and beside a wall, 1 far from everything. */
  open: number[];
  /** False when the goal cannot be reached: the route then ends at the closest place that can. */
  complete: boolean;
};

/** What a route goes around. */
type RouteSolids = { readonly forDrone: readonly Solid[]; readonly crowns?: readonly Crown[] };

export class AirRoutes {
  private readonly cells = new Map<number, Air>();
  private known: readonly Solid[] = [];
  /** Cells looked at by the last search, for tests. */
  looked = 0;

  private readonly solids: RouteSolids;
  /** The net stops only the ball, but a drone that flies through it on its own looks wrong. */
  private readonly net = new Collider(netSheets());

  constructor(solids: RouteSolids) {
    this.solids = solids;
  }

  /** The way from one point to another, around everything solid and around the ball. */
  find(from: Vector3, to: Vector3, ball?: Vector3): Route {
    // A part of the world that came or went changes the air.
    const { forDrone } = this.solids;
    if (this.known.length !== forDrone.length || this.known.some((s, i) => s !== forDrone[i])) {
      this.cells.clear();
      this.known = [...forDrone];
    }
    this.looked = 0;
    const direct = [from.clone(), to.clone()];
    const [awayFrom, awayTo] = [fromHome(from) > 0, fromHome(to) > 0];
    const far = awayFrom || awayTo;
    if (from.distanceTo(to) < CELL * 1.5 || (!far && this.clear(from, to, ball))) return this.route(direct, true);
    if (far) return this.findFar(from, to, awayFrom, awayTo, ball);
    const near = this.findNear(from, to, ball);
    return this.route(this.round(near.corners, ball), near.complete);
  }

  /** In the room and on the balcony. */
  private findNear(from: Vector3, to: Vector3, ball?: Vector3): { corners: Vector3[]; complete: boolean } {
    // Through the window it goes by way of the gap: a search that heads straight for the wall looks everywhere else first.
    const legs = outdoors(from) === outdoors(to) ? [from, to] : [from, GAP, to];
    const corners = [from.clone()];
    let complete = true;
    for (let n = 1; complete && n < legs.length; n++) {
      const leg = this.search(legs[n - 1], legs[n], ball);
      corners.push(...leg.corners.slice(1));
      complete = leg.complete;
    }
    return { corners: this.straighten(corners, ball), complete };
  }

  /** From or to somewhere over the quarter, by way of the gate over the rail when the other end is at home. */
  private findFar(from: Vector3, to: Vector3, awayFrom: boolean, awayTo: boolean, ball?: Vector3): Route {
    const open = new OpenRoutes(this.solids.forDrone, this.solids.crowns);
    const corners = [from.clone()];
    let complete = true;
    if (!awayFrom) ({ complete } = this.join(corners, this.findNear(from, GATE, ball)));
    if (complete) ({ complete } = this.join(corners, open.find(awayFrom ? from : GATE, awayTo ? to : GATE)));
    if (complete && !awayTo) ({ complete } = this.join(corners, this.findNear(GATE, to, ball)));
    this.looked += open.looked;
    return this.route(this.round(corners, ball, open), complete, open);
  }

  /** Adds a leg of a way to the legs before it. */
  private join(corners: Vector3[], leg: { corners: Vector3[]; complete: boolean }): { complete: boolean } {
    corners.push(...leg.corners.slice(1));
    return leg;
  }

  private route(line: readonly Vector3[], complete: boolean, far?: OpenRoutes): Route {
    const points = resample(line);
    // Between the window and the gate everything is as in the room.
    const free = points.map((p) => (far && (p.z > GATE.z || fromHome(p) > 0) ? Math.min(far.roomAt(p, FAR_LOOK), p.distanceTo(GATE)) : 0));
    const open = free.map(openness);
    const limit = points.map((p, n) => {
      if (free[n] > CAREFUL) return Infinity;
      if (this.fits(p, CAREFUL)) return Infinity;
      if (this.fits(p, NARROW)) return CLOSE_SPEED;
      return this.fits(p) ? NARROW_SPEED : TIGHT_SPEED;
    });
    return { points, limit, open, complete };
  }

  /** Whether a body of the drone's shape and the given radius touches nothing at a point inside the airspace. */
  fits(point: Vector3, radius = EASY): boolean {
    if (confine(moved.copy(point))) return false;
    for (const collider of this.solids.forDrone) {
      if (collider.resolve(moved.copy(point), radius, undefined, SQUASH)) return false;
    }
    return !this.net.resolve(moved.copy(point), radius, undefined, SQUASH);
  }

  private air(cell: number): Air {
    let known = this.cells.get(cell);
    if (known === undefined) {
      centre(cell, probe);
      known = this.fits(probe) ? OPEN : this.fits(probe, TIGHT) ? SNUG : BLOCKED;
      this.cells.set(cell, known);
    }
    return known;
  }

  /** Whether the drone can fly straight between two points with room to spare. */
  clear(a: Vector3, b: Vector3, ball?: Vector3): boolean {
    const far = heading.subVectors(b, a).length();
    if (far < 1e-6) return true;
    heading.divideScalar(far);
    // The quick test first: a wall in between ends it.
    for (const collider of this.solids.forDrone) if (collider.cast(a, heading, far) < far) return false;
    // A tight spot at one end is no reason to creep out of it cell by cell.
    const tightStart = this.fits(a) ? 0 : LEAVE;
    const tightEnd = this.fits(b) ? 0 : LEAVE;
    const steps = Math.ceil(far / STEP);
    for (let i = 0; i <= steps; i++) {
      const along = (far * i) / steps;
      probe.lerpVectors(a, b, i / steps);
      if (ball && probe.distanceTo(ball) < BALL_ROOM) return false;
      if (!this.fits(probe, along < tightStart || far - along < tightEnd ? TIGHT : EASY)) return false;
    }
    return true;
  }

  private search(from: Vector3, to: Vector3, ball?: Vector3): { corners: Vector3[]; complete: boolean } {
    const start = this.nearestCell(from);
    const goal = this.nearestCell(to);
    const target = centre(goal ?? cellAt(to), new Vector3());
    if (start === null) return { corners: [from.clone(), from.clone()], complete: false };
    const cost = new Map<number, number>([[start, 0]]);
    const came = new Map<number, number>();
    const done = new Set<number>();
    const queue = new Queue();
    const at = new Vector3();
    const left = (cell: number): number => centre(cell, at).distanceTo(target) / CELL;
    queue.push(start, left(start) * GREED);
    let closest = start;
    let closestLeft = left(start);
    let reached = false;

    while (queue.size > 0 && done.size < MAX_CELLS) {
      const cell = queue.pop();
      if (done.has(cell)) continue;
      done.add(cell);
      const remains = left(cell);
      if (remains < closestLeft) {
        closest = cell;
        closestLeft = remains;
      }
      if (cell === goal) {
        reached = true;
        break;
      }
      const i = part(cell, 20);
      const j = part(cell, 10);
      const k = part(cell, 0);
      let feels = this.air(cell) === SNUG ? TIGHT_COST : 1;
      for (const [di, dj, dk] of NEIGHBOURS) {
        if (this.air(key(i + di, j + dj, k + dk)) !== OPEN) {
          feels *= BESIDE_COST;
          break;
        }
      }
      const spent = cost.get(cell) as number;
      for (const [di, dj, dk, far] of NEIGHBOURS) {
        const next = key(i + di, j + dj, k + dk);
        if (done.has(next) || this.air(next) === BLOCKED) continue;
        if (ball && centre(next, at).distanceTo(ball) < BALL_ROOM && next !== goal) continue;
        const total = spent + far * feels;
        if (total >= (cost.get(next) ?? Infinity)) continue;
        cost.set(next, total);
        came.set(next, cell);
        queue.push(next, total + left(next) * GREED);
      }
    }
    this.looked += done.size;

    const corners: Vector3[] = [];
    for (let cell: number | undefined = reached ? goal ?? closest : closest; cell !== undefined; cell = came.get(cell))
      corners.push(centre(cell, new Vector3()));
    corners.push(from.clone());
    corners.reverse();
    // The last bit from the cell to the goal itself, when the drone fits there.
    const complete = reached && this.fits(to, TIGHT);
    if (complete) corners.push(to.clone());
    return { corners, complete };
  }

  /** The free cell around a point, or null when it is deep inside something. */
  private nearestCell(point: Vector3): number | null {
    const middle = cellAt(point);
    if (this.air(middle) !== BLOCKED) return middle;
    const i = part(middle, 20);
    const j = part(middle, 10);
    const k = part(middle, 0);
    const at = new Vector3();
    let best: number | null = null;
    let nearest = Infinity;
    const reach = 4;
    for (let di = -reach; di <= reach; di++)
      for (let dj = -reach; dj <= reach; dj++)
        for (let dk = -reach; dk <= reach; dk++) {
          const cell = key(i + di, j + dj, k + dk);
          const far = centre(cell, at).distanceToSquared(point);
          if (far >= nearest || this.air(cell) === BLOCKED) continue;
          best = cell;
          nearest = far;
        }
    return best;
  }

  /** Leaves out the corners that a straight flight can skip. */
  private straighten(corners: readonly Vector3[], ball?: Vector3): Vector3[] {
    const kept = [corners[0]];
    let at = 0;
    while (at < corners.length - 1) {
      let next = at + 1;
      // Doubling steps find the far end fast, halving steps find the last corner in sight.
      let jump = 2;
      while (next < corners.length - 1) {
        const try_ = Math.min(at + jump, corners.length - 1);
        if (try_ <= next || !this.clear(corners[at], corners[try_], ball)) break;
        next = try_;
        jump *= 2;
      }
      for (let gap = jump / 2; gap >= 1; gap = Math.floor(gap / 2)) {
        const try_ = Math.min(next + gap, corners.length - 1);
        if (try_ > next && this.clear(corners[at], corners[try_], ball)) next = try_;
      }
      kept.push(corners[next]);
      at = next;
    }
    return kept;
  }

  /** Turns each corner into an arc that still clears everything. */
  private round(corners: readonly Vector3[], ball?: Vector3, far?: OpenRoutes): Vector3[] {
    if (corners.length < 3) return corners.map((c) => c.clone());
    const out = [corners[0].clone()];
    const into = new Vector3();
    const onward = new Vector3();
    for (let n = 1; n + 1 < corners.length; n++) {
      const corner = corners[n];
      into.subVectors(corners[n - 1], corner);
      onward.subVectors(corners[n + 1], corner);
      const most = !far ? MAX_CUT : fromHome(corner) > 0 ? OPEN_CUT : corner.equals(GATE) ? GATE_CUT : MAX_CUT;
      let cut = Math.min(most, into.length() * 0.48, onward.length() * 0.48);
      into.normalize();
      onward.normalize();
      for (; cut > 0.03; cut *= 0.65) {
        const arc = curve(corner, into, onward, cut);
        const free = far && fromHome(corner) > 0 ? far.bends(arc) : arc.every((p) => this.fits(p));
        if (free && !(ball && arc.some((p) => p.distanceTo(ball) < BALL_ROOM))) {
          out.push(...arc);
          break;
        }
      }
      if (cut <= 0.03) out.push(corner.clone());
    }
    out.push(corners[corners.length - 1].clone());
    return out;
  }
}

function cellAt(point: Vector3): number {
  return key(Math.round(point.x / CELL), Math.round(point.y / CELL), Math.round(point.z / CELL));
}

function centre(cell: number, out: Vector3): Vector3 {
  return out.set(part(cell, 20) * CELL, part(cell, 10) * CELL, part(cell, 0) * CELL);
}

function curve(corner: Vector3, into: Vector3, onward: Vector3, cut: number): Vector3[] {
  const steps = Math.max(4, Math.min(48, Math.ceil(cut / 0.03)));
  return Array.from({ length: steps + 1 }, (_, n) => {
    const t = n / steps;
    return corner
      .clone()
      .addScaledVector(into, cut * (1 - t) ** 2)
      .addScaledVector(onward, cut * t ** 2);
  });
}

/** Points close together along a line of points, and wider apart far from home. */
function resample(line: readonly Vector3[]): Vector3[] {
  const out = [line[0].clone()];
  const gapAt = (p: Vector3): number => Math.min(OPEN_APART, POINTS_APART + fromHome(p) * 0.04);
  let gap = gapAt(line[0]);
  let need = gap;
  for (let n = 1; n < line.length; n++) {
    const a = line[n - 1];
    const b = line[n];
    const far = a.distanceTo(b);
    let along = need;
    for (; along < far; along += gap) {
      const next = new Vector3().lerpVectors(a, b, along / far);
      out.push(next);
      gap = gapAt(next);
    }
    need = along - far;
  }
  const end = line[line.length - 1];
  if (out.length > 1 && out[out.length - 1].distanceTo(end) < gap * 0.5) out.pop();
  out.push(end.clone());
  return out;
}
