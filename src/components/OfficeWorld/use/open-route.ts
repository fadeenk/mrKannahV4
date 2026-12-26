import { MathUtils, Vector3 } from "three";
import { inAir } from "../sim/airspace.ts";
import type { Solid } from "../sim/collider.ts";
import type { Crown } from "../sim/solids.ts";
import { DRONE_RADIUS } from "../sim/drone.ts";

const KEEP = DRONE_RADIUS + 0.06;
const SQUEEZE = DRONE_RADIUS + 0.004;
const STEP_OUT = [0.12, 0.25, 0.45, 0.8];
const LOOK = 6;
const LEAST_STEP = 0.03;
const STEEP = [0.3, 0.6, 1, 1.3, Math.PI / 2];
const ASIDE = [0, 0.5, -0.5, 1.1, -1.1, 1.9, -1.9, Math.PI];
const CLIMBS = [4, 9, 18];
const LANES = [1.5, 5.5];
const IN_LEAVES = 1.5;
const LEAF_STEP = 0.4;
const CURVE = 0.3;
const CELLS = [0.7, 0.35, 0.17];
const MOST_CELLS = 1600;
const ASK_EVERY = 5;

const OPENS = { from: 0.5, to: 5, bend: 0.65 } as const;
export const openness = (free: number): number => MathUtils.clamp((free - OPENS.from) / (OPENS.to - OPENS.from), 0, 1) ** OPENS.bend;
const paceAt = (free: number): number => MathUtils.lerp(2.6, 20, openness(free));

const NEIGHBOURS = Array.from({ length: 27 }, (_, n) => new Vector3((n % 3) - 1, (Math.floor(n / 3) % 3) - 1, Math.floor(n / 9) - 1)).filter(
  (way) => way.lengthSq() > 0,
);

const at = new Vector3();
const way = new Vector3();

type Cell = { place: Vector3; free: number; cost: number; from: Cell | null; done: boolean };

export class OpenRoutes {
  looked = 0;
  private readonly solids: readonly Solid[];

  private readonly crowns: readonly Crown[];

  constructor(solids: readonly Solid[], crowns: readonly Crown[] = []) {
    this.solids = solids;
    this.crowns = crowns;
  }

  private toLeaves(point: Vector3): number {
    let least = LOOK;
    for (const { x, y, z, r } of this.crowns) least = Math.min(least, Math.hypot(x - point.x, y - point.y, z - point.z) - r);
    return least;
  }

  private room(point: Vector3, far: number): number {
    let free = far;
    for (const solid of this.solids) free = solid.room(point, free, true);
    return free;
  }

  private seconds(a: Vector3, b: Vector3, keep = KEEP): number {
    if (!inAir(a, b)) return Infinity;
    const far = a.distanceTo(b);
    let sum = 0;
    for (let along = 0; along < far; ) {
      const free = this.room(at.lerpVectors(a, b, along / far), LOOK);
      if (free < keep) return Infinity;
      const leaves = this.toLeaves(at);
      const step = Math.max(LEAST_STEP, Math.min(free - keep, Math.max(leaves, LEAF_STEP)));
      sum += Math.min(step, far - along) / (leaves > 0 ? paceAt(free) : IN_LEAVES);
      along += step;
    }
    return this.room(b, keep + 0.01) >= keep ? sum : Infinity;
  }

  private clear(a: Vector3, b: Vector3, keep = KEEP): boolean {
    return this.seconds(a, b, keep) < Infinity;
  }

  find(from: Vector3, to: Vector3): { corners: Vector3[]; complete: boolean } {
    const start = this.stepOut(from);
    if (!start) return { corners: [from.clone(), from.clone()], complete: false };
    const lead = start === from ? [from.clone()] : [from.clone(), start];
    const over = this.over(start, to);
    if (over) return { corners: [...lead, ...over], complete: true };
    for (const size of CELLS) {
      const found = this.search(start, to, size);
      if (found) return { corners: [...lead, ...found], complete: true };
    }
    return { corners: [...lead, ...(start === from ? [from.clone()] : [])], complete: false };
  }

  private stepOut(from: Vector3): Vector3 | null {
    if (this.room(from, KEEP + 0.01) >= KEEP) return from;
    for (const far of STEP_OUT) {
      let best: Vector3 | null = null;
      let most = KEEP;
      for (const next of NEIGHBOURS) {
        const out = from.clone().addScaledVector(way.copy(next).normalize(), far);
        const free = this.room(out, 1);
        if (free <= most || !inAir(from, out)) continue;
        if (this.solids.some((solid) => solid.cast(from, way.copy(next).normalize(), far) < far)) continue;
        best = out;
        most = free;
      }
      if (best) return best;
    }
    return null;
  }

  private over(from: Vector3, to: Vector3, quick = false): Vector3[] | null {
    let least = this.seconds(from, to);
    let best: Vector3[] | null = least < Infinity ? [to.clone()] : null;
    if (quick && best) return best;
    const home = Math.atan2(to.x - from.x, to.z - from.z);
    const fastest = 1 / paceAt(LOOK);
    for (const steep of quick ? STEEP.slice(-1) : STEEP)
      for (const aside of steep > 1.5 ? [0] : ASIDE) {
        const flat = Math.cos(steep);
        way.set(Math.sin(home + aside) * flat, Math.sin(steep), Math.cos(home + aside) * flat);
        const high = LANES.map((y) => (y - from.y) / way.y).filter((far) => far > 1);
        for (const far of high.length ? [...CLIMBS.filter((c) => c < high[0]), ...high] : CLIMBS.slice(0, 1)) {
          const top = from.clone().addScaledVector(way, far);
          const atBest = (far + top.distanceTo(to)) * fastest + CURVE;
          if (atBest >= least) continue;
          const climb = this.seconds(from, top) + CURVE;
          if (climb + top.distanceTo(to) * fastest >= least) continue;
          const all = climb + this.seconds(top, to);
          if (all >= least) continue;
          least = all;
          best = [top, to.clone()];
        }
      }
    return best;
  }

  private search(from: Vector3, to: Vector3, size: number): Vector3[] | null {
    const cells = new Map<string, Cell>();
    const first: Cell = { place: from.clone(), free: this.room(from, LOOK), cost: 0, from: null, done: false };
    const open: Cell[] = [first];
    cells.set("0,0,0", first);
    const index = new Map<Cell, readonly [number, number, number]>([[first, [0, 0, 0]]]);
    const left = ({ place }: Cell): number => Math.min(place.distanceTo(to), Math.max(0, LANES[0] - place.y) * 1.5);
    for (let looked = 0; open.length > 0 && looked < MOST_CELLS; looked++, this.looked++) {
      let pick = 0;
      for (let n = 1; n < open.length; n++) if (open[n].cost + left(open[n]) < open[pick].cost + left(open[pick])) pick = n;
      const cell = open[pick];
      open[pick] = open[open.length - 1];
      open.pop();
      cell.done = true;
      if (looked % ASK_EVERY === 0 && looked > 0) {
        const on = this.over(cell.place, to, true);
        if (on) return [...this.trail(cell), ...on];
      }
      const [i, j, k] = index.get(cell) as readonly [number, number, number];
      for (const step of NEIGHBOURS) {
        const next = [i + step.x, j + step.y, k + step.z] as const;
        const key = next.join();
        const known = cells.get(key);
        if (known?.done) continue;
        const cost = cell.cost + step.length() * size;
        if (known && known.cost <= cost) continue;
        const place = known?.place ?? from.clone().addScaledVector(step, size).add(at.set(i, j, k).multiplyScalar(size));
        if (cell.free < size * step.length() + KEEP && !this.clear(cell.place, place)) continue;
        if (!inAir(cell.place, place)) continue;
        const made = known ?? { place, free: this.room(place, LOOK), cost, from: cell, done: false };
        made.cost = cost;
        made.from = cell;
        if (known) continue;
        cells.set(key, made);
        index.set(made, next);
        open.push(made);
      }
    }
    return null;
  }

  private trail(end: Cell): Vector3[] {
    const places: Vector3[] = [];
    for (let cell: Cell | null = end; cell; cell = cell.from) places.push(cell.place);
    places.reverse();
    const kept: Vector3[] = [];
    for (let n = 0; n < places.length - 1; ) {
      let next = n + 1;
      for (let far = places.length - 1; far > next; far--)
        if (this.clear(places[n], places[far])) {
          next = far;
          break;
        }
      kept.push(places[next]);
      n = next;
    }
    return kept;
  }

  roomAt(point: Vector3, far: number): number {
    return this.room(point, far);
  }

  bends(points: readonly Vector3[]): boolean {
    return points.every((p, n) => (n === 0 ? this.room(p, KEEP) >= SQUEEZE : this.clear(points[n - 1], p, SQUEEZE)));
  }
}
