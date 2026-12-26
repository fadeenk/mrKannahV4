import { MathUtils, Vector3 } from "three";
import type { ContactHandler, Solid } from "./collider.ts";

/**
 * Houses, roofs and poles as plain convex shapes. They need no mesh and no tree of triangles, so a whole quarter of
 * them is ready in a moment, and whatever gets into one is pushed out through its nearest side.
 */

export type Block = {
  /** Sides as `nx, ny, nz, d`: the inside is where `n · p < d`. */
  planes: readonly number[];
  min: readonly [number, number, number];
  max: readonly [number, number, number];
  /** Too thin to slow a flight down from afar, such as a pole. */
  thin: boolean;
};

type Span = readonly [number, number];

export function boxBlock(x: Span, y: Span, z: Span, thin = false): Block {
  const planes = [1, 0, 0, x[1], -1, 0, 0, -x[0], 0, 1, 0, y[1], 0, -1, 0, -y[0], 0, 0, 1, z[1], 0, 0, -1, -z[0]];
  return { planes, min: [x[0], y[0], z[0]], max: [x[1], y[1], z[1]], thin };
}

/** A pole with eight sides. `lean` is where its top stands beside its foot. */
export function postBlock(x: number, z: number, r: number, y: Span, lean: Span = [0, 0]): Block {
  const planes = [0, 1, 0, y[1], 0, -1, 0, -y[0]];
  const [sx, sz] = [lean[0] / (y[1] - y[0]), lean[1] / (y[1] - y[0])];
  for (let k = 0; k < 8; k++) {
    const [nx, nz] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
    const down = nx * sx + nz * sz;
    const long = Math.hypot(1, down);
    planes.push(nx / long, -down / long, nz / long, (nx * x + nz * z + r - down * y[0]) / long);
  }
  return {
    planes,
    min: [x - r + Math.min(0, lean[0]), y[0], z - r + Math.min(0, lean[1])],
    max: [x + r + Math.max(0, lean[0]), y[1], z + r + Math.max(0, lean[1])],
    thin: true,
  };
}

/** An upright plate: a convex outline of points (x, y), either way round, between two places on Z. */
export function plateBlock(outline: readonly Span[], z: Span): Block {
  const planes = [0, 0, 1, z[1], 0, 0, -1, -z[0]];
  const [cx, cy] = [0, 1].map((k) => outline.reduce((sum, spot) => sum + spot[k], 0) / outline.length);
  outline.forEach(([ax, ay], i) => {
    const [bx, by] = outline[(i + 1) % outline.length];
    const long = Math.hypot(bx - ax, by - ay);
    const [nx, ny] = [(by - ay) / long, (ax - bx) / long];
    const way = nx * (ax - cx) + ny * (ay - cy) > 0 ? 1 : -1;
    planes.push(nx * way, ny * way, 0, (nx * ax + ny * ay) * way);
  });
  const [xs, ys] = [outline.map(([x]) => x), outline.map(([, y]) => y)];
  return { planes, min: [Math.min(...xs), Math.min(...ys), z[0]], max: [Math.max(...xs), Math.max(...ys), z[1]], thin: false };
}

/**
 * A roof over a rectangle, from its eaves `y[0]` to its ridge `y[1]`. `hip` is how far each end of the ridge stands
 * inside the rectangle: 0 makes a gable. `along` is the axis of the ridge.
 */
export function roofBlock(x: Span, y: Span, z: Span, along: "x" | "z", hip: Span = [0, 0]): Block {
  const [ridge, side] = along === "x" ? [x, z] : [z, x];
  const high = y[1] - y[0];
  const half = (side[1] - side[0]) / 2;
  const planes: number[] = [0, -1, 0, -y[0]];
  /** A slope that rises `high` over `run` metres from `edge`, and looks along `way`. */
  const slope = (axis: "ridge" | "side", way: 1 | -1, edge: number, run: number): void => {
    const long = Math.hypot(high, run);
    const [out, up] = [(way * high) / long, run / long];
    const onX = (axis === "ridge") === (along === "x");
    planes.push(onX ? out : 0, up, onX ? 0 : out, out * edge + up * y[0]);
  };
  slope("side", 1, side[1], half);
  slope("side", -1, side[0], half);
  slope("ridge", 1, ridge[1], hip[1]);
  slope("ridge", -1, ridge[0], hip[0]);
  return { planes, min: [x[0], y[0], z[0]], max: [x[1], y[1], z[1]], thin: false };
}

/** Metres of one square of the ground plan. */
const CELL = 8;
const LEAST = 1e-9;

const push = new Vector3();

/** Many blocks as one solid, sorted by where they stand on the ground. */
export class Blocks implements Solid {
  readonly restitution: number;
  private readonly blocks: Block[] = [];
  private readonly cells = new Map<number, number[]>();
  /** The last query that looked at each block: one that stands on two squares counts once. */
  private readonly asked: number[] = [];
  private query = 0;

  constructor(blocks: readonly Block[] = [], restitution = 0.4) {
    this.restitution = restitution;
    this.add(blocks);
  }

  add(blocks: readonly Block[]): void {
    for (const block of blocks) {
      const { min, max } = block;
      const n = this.blocks.push(block) - 1;
      this.asked.push(0);
      this.over(min[0], max[0], min[2], max[2], (cell) => {
        const here = this.cells.get(cell);
        if (here) here.push(n);
        else this.cells.set(cell, [n]);
      });
    }
  }

  get size(): number {
    return this.blocks.length;
  }

  private over(x0: number, x1: number, z0: number, z1: number, each: (cell: number) => void): void {
    for (let i = Math.floor(x0 / CELL); i <= Math.floor(x1 / CELL); i++)
      for (let k = Math.floor(z0 / CELL); k <= Math.floor(z1 / CELL); k++) each(cellOf(i, k));
  }

  /** Calls `each` once for every block that may touch a rectangle on the ground. */
  private near(x0: number, x1: number, z0: number, z1: number, each: (block: Block) => void): void {
    const query = ++this.query;
    this.over(x0, x1, z0, z1, (cell) => {
      for (const n of this.cells.get(cell) ?? []) {
        if (this.asked[n] === query) continue;
        this.asked[n] = query;
        each(this.blocks[n]);
      }
    });
  }

  resolve(center: Vector3, radius: number, onContact?: ContactHandler, squash = 1): boolean {
    let touched = false;
    const half = radius * squash;
    this.near(center.x - radius, center.x + radius, center.z - radius, center.z + radius, ({ planes, min, max, thin }) => {
      if (center.y - half > max[1] || center.y + half < min[1]) return;
      let least = -Infinity;
      let side = 0;
      /** Metres to rise until the body is over the block. */
      let rise = Infinity;
      let buried = !thin;
      for (let p = 0; p < planes.length; p += 4) {
        const [nx, ny, nz] = [planes[p], planes[p + 1], planes[p + 2]];
        // How far the flat body reaches toward this side.
        const reach = radius * Math.sqrt(nx * nx + squash * squash * ny * ny + nz * nz);
        const past = nx * center.x + ny * center.y + nz * center.z - planes[p + 3] - reach;
        if (past >= 0) return;
        if (past + reach > 0) buried = false;
        if (ny > 0) rise = Math.min(rise, -past / ny);
        if (past <= least) continue;
        least = past;
        side = p;
      }
      if (least > -LEAST) return;
      // No flight gets this deep. Whoever is put into a house leaves it through the roof: beside it may stand the next.
      if (buried) center.addScaledVector(push.set(0, 1, 0), rise);
      else center.addScaledVector(push.set(planes[side], planes[side + 1], planes[side + 2]), -least);
      touched = true;
      onContact?.(push);
    });
    return touched;
  }

  cast(origin: Vector3, direction: Vector3, far: number): number {
    let open = far;
    const { x: dx, y: dy, z: dz } = direction;
    const query = ++this.query;
    // Square by square along the ray, so that a long look over the quarter asks only what stands below it.
    let [i, k] = [Math.floor(origin.x / CELL), Math.floor(origin.z / CELL)];
    const [si, sk] = [Math.sign(dx), Math.sign(dz)];
    const until = (at: number, d: number, n: number): number => (d === 0 ? Infinity : ((n + (d > 0 ? 1 : 0)) * CELL - at) / d);
    let [ti, tk] = [until(origin.x, dx, i), until(origin.z, dz, k)];
    for (let entered = 0; entered < open; ) {
      for (const n of this.cells.get(cellOf(i, k)) ?? []) {
        if (this.asked[n] === query) continue;
        this.asked[n] = query;
        const { planes } = this.blocks[n];
        let [enter, leave] = [0, open];
        for (let p = 0; p < planes.length && enter < leave; p += 4) {
          const left = planes[p + 3] - planes[p] * origin.x - planes[p + 1] * origin.y - planes[p + 2] * origin.z;
          const along = planes[p] * dx + planes[p + 1] * dy + planes[p + 2] * dz;
          if (Math.abs(along) < LEAST) {
            if (left < 0) leave = -1;
          } else if (along < 0) enter = Math.max(enter, left / along);
          else leave = Math.min(leave, left / along);
        }
        if (enter < leave) open = enter;
      }
      if (ti < tk) {
        entered = ti;
        i += si;
        ti += CELL / Math.abs(dx);
      } else {
        entered = tk;
        k += sk;
        tk += CELL / Math.abs(dz);
      }
    }
    return open;
  }

  room(point: Vector3, far: number, all = false): number {
    let least = far;
    this.near(point.x - far, point.x + far, point.z - far, point.z + far, ({ planes, min, max, thin }) => {
      if (thin && !all) return;
      const beside = (at: number, axis: number): number => Math.max(min[axis] - at, 0, at - max[axis]);
      let away = Math.hypot(beside(point.x, 0), beside(point.y, 1), beside(point.z, 2));
      if (away >= least) return;
      for (let p = 0; p < planes.length; p += 4)
        away = Math.max(away, planes[p] * point.x + planes[p + 1] * point.y + planes[p + 2] * point.z - planes[p + 3]);
      least = Math.min(least, away);
    });
    return least;
  }

  /** Metres that a point lies inside the deepest block around it, 0 in the open. */
  depth(point: Vector3): number {
    let deepest = 0;
    this.near(point.x, point.x, point.z, point.z, ({ planes }) => {
      let out = -Infinity;
      for (let p = 0; p < planes.length; p += 4)
        out = Math.max(out, planes[p] * point.x + planes[p + 1] * point.y + planes[p + 2] * point.z - planes[p + 3]);
      deepest = Math.max(deepest, -out);
    });
    return MathUtils.clamp(deepest, 0, Infinity);
  }
}

/** The key of a square of the plan. */
const cellOf = (i: number, k: number): number => (i + 512) * 1024 + (k + 512);
