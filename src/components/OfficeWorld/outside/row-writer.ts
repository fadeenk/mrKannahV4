import { Color } from "three";
import { FacadeWriter, type Paint } from "./facade-writer.ts";
import { SCALE, STREET_Y } from "./layout.ts";
import { random } from "./random.ts";
import { ShapeWriter, type Look, type Point3 } from "./shape-writer.ts";
import { MODE, styleOf, type StyleName } from "./towers-styles.ts";

export const m = (real: number): number => real * SCALE;
const parsed = new Map<string, Color>();
export const plainColor = (hex: string): Color => {
  let color = parsed.get(hex);
  if (!color) parsed.set(hex, (color = new Color(hex)));
  return color;
};
export const colorOf = (hex: string, strength = 1): Color => plainColor(hex).clone().multiplyScalar(strength);

export const ROOMS: StyleName = "punched";
export const GLASS: StyleName = "teal";
export const BANDS: StyleName = "ribbons";

const LAMPLIGHT = new Color(1, 0.7, 0.42);

export type Spot = readonly [x: number, z: number];
type Three = readonly [number, number, number];
const FLAT = [0, 0, 1, 0, 1, 1, 0, 1];
const LEDGE_LAMPS = [1, 9, 1, 9, 1, 9, 1, 9];

export const PROUD = 3.2;

export type Zone = {
  to: number | ((t: number, corner: number) => number);
  paint: Paint;
  out?: number;
  carry?: boolean;
};

export type StackOptions = {
  from?: number;
  lid?: string;
  smooth?: boolean;
  round?: boolean;
};

function lineOf(front: readonly Spot[], round: boolean) {
  const last = front.length - 1;
  const pieces = front.slice(1).map(([bx, bz], i) => {
    const [ax, az] = front[i];
    const long = Math.hypot(bx - ax, bz - az);
    const [dx, dz] = [(bx - ax) / long, (bz - az) / long];
    return { long, dx, dz, nx: -dz, nz: dx };
  });
  const total = pieces.reduce((sum, p) => sum + p.long, 0);
  let run = 0;
  const share = [0, ...pieces.map((p) => (run += p.long) / total)];
  const corners = front.map((_, i) => {
    const [p, q] = [pieces[Math.max(0, i - 1)], pieces[Math.min(last - 1, i)]];
    const [x, z] = [p.nx + q.nx, p.nz + q.nz];
    const long = Math.hypot(x, z) || 1;
    const stretch = 1 / Math.max(0.5, (x * p.nx + z * p.nz) / long);
    return { x: (x / long) * stretch, z: (z / long) * stretch, nx: x / long, nz: z / long };
  });
  const at = (i: number, out: number): Spot => {
    const past = round ? 0 : i === 0 ? -out : i === last ? out : 0;
    const { dx, dz } = pieces[i === 0 ? 0 : last - 1];
    return [front[i][0] + corners[i].x * out + dx * past, front[i][1] + corners[i].z * out + dz * past];
  };
  return { last, pieces, total, share, corners, at };
}

type Storey = { low: readonly number[]; top: readonly number[]; foot: readonly number[]; out: number; was: number; own: Paint; rowAt: (y: number) => number; across: (long: number) => number };

export class RowWriter {
  protected readonly blocks = new FacadeWriter();
  protected readonly shapes = new ShapeWriter();
  protected readonly rnd: () => number;

  constructor(seed: number) {
    this.rnd = random(seed);
  }

  protected wall(hex: string, style: StyleName, wash: number, _top?: number): Paint {
    return { style, color: plainColor(hex), flood: LAMPLIGHT.clone().multiplyScalar(wash), seed: this.rnd() };
  }

  protected slab(front: readonly Spot[], deep: number, y0: number, tops: number | readonly number[], side: Paint, lid = "#8b857b"): void {
    const to = typeof tops === "number" ? tops : (_: number, corner: number): number => tops[corner];
    this.stack(front, deep, [{ to, paint: side }], { from: y0, lid });
  }

  protected stack(front: readonly Spot[], deep: number, zones: readonly Zone[], { from = 0, lid = "#8b857b", smooth = false, round = false }: StackOptions = {}): void {
    const { blocks } = this;
    const line = lineOf(front, round);
    const { last, pieces, total, share, corners, at } = line;
    let low = front.map(() => STREET_Y + from);
    let foot = low;
    let was = 0;
    let row = Math.round(from / 2.2);
    zones.forEach(({ to, paint, out = 0, carry = false }, k) => {
      const top = share.map((t, i) => STREET_Y + (typeof to === "number" ? to : to(t, i)));
      if (!carry) foot = low;
      const over = zones[k + 1]?.out ?? 0;
      const own: Paint = { ...paint, under: Math.max(0, over - out) };
      const { bay, floor, piers, mode } = styleOf(paint.style);
      const whole = MODE[mode ?? "rooms"] >= MODE.neon;
      const [base, high] = [Math.min(...low), Math.max(...top)];
      const floors = whole ? 1 : Math.max(1, Math.round((high - base) / floor));
      const rowAt = (y: number): number => (whole ? 0 : row) + ((y - base) / (high - base)) * floors;
      const group = piers?.[0] ?? 1;
      const across = (long: number): number => (whole ? long : Math.max(1, Math.round(long / bay / group)) * group);
      const spots = front.map((_, i) => at(i, out));

      const cells = across(total);
      let u = 0;
      for (let i = 0; i < last; i++) {
        const { long, nx, nz } = pieces[i];
        const ax = spots[i][0];
        const az = spots[i][1];
        const bx = spots[i + 1][0];
        const bz = spots[i + 1][1];
        const next = smooth ? share[i + 1] * cells : u + across(long);
        let normals: Three | readonly Three[] = [nx, 0, nz];
        if (smooth) {
          const from: Three = [corners[i].nx, 0, corners[i].nz];
          const to: Three = [corners[i + 1].nx, 0, corners[i + 1].nz];
          normals = [from, to, to, from];
        }
        const l0 = low[i];
        const l1 = low[i + 1];
        const t0 = top[i];
        const t1 = top[i + 1];
        blocks.quad(
          [ax, l0, az, bx, l1, bz, bx, t1, bz, ax, t0, az],
          normals,
          own,
          [u, rowAt(l0), next, rowAt(l1), next, rowAt(t1), u, rowAt(t0)],
          [l0 - foot[i], t0 - l0, l1 - foot[i + 1], t1 - l1, t1 - foot[i + 1], 0, t0 - foot[i], 0],
        );
        u = next;
        const step = out - was;
        if (Math.abs(step) < 0.25 || k === 0) continue;
        const c = at(i, was);
        const d = at(i + 1, was);
        blocks.quad([c[0], l0, c[1], d[0], l1, d[1], bx, l1, bz, ax, l0, az], [0, step > 0 ? -1 : 1, 0], { ...paint, style: "plain" }, FLAT, LEDGE_LAMPS);
      }

      if (!round) this.ends(line, deep, { low, top, foot, out, was: k === 0 ? out : was, own, rowAt, across });
      low = top;
      was = out;
      row += floors;
    });

    const cover: Paint = { style: "roof", color: plainColor(lid), haze: zones[0].paint.haze };
    for (let i = 0; i < last; i++) {
      const a = at(i, was);
      const b = at(i + 1, was);
      const n0 = round || smooth ? corners[i] : pieces[i];
      const n1 = round || smooth ? corners[i + 1] : pieces[i];
      const c: Spot = [front[i + 1][0] - n1.nx * deep, front[i + 1][1] - n1.nz * deep];
      const d: Spot = [front[i][0] - n0.nx * deep, front[i][1] - n0.nz * deep];
      blocks.quad([c[0], low[i + 1], c[1], d[0], low[i], d[1], a[0], low[i], a[1], b[0], low[i + 1], b[1]], [0, 1, 0], cover, FLAT);
      blocks.stand([a, b, c, d], Math.max(low[i], low[i + 1]) - STREET_Y);
    }
  }

  private ends({ last, pieces, at }: ReturnType<typeof lineOf>, deep: number, { low, top, foot, out, was, own, rowAt, across }: Storey): void {
    const thick = across(deep + out);
    for (const i of [0, last]) {
      const { dx, dz, nx, nz } = pieces[i === 0 ? 0 : last - 1];
      const sign = i === 0 ? -1 : 1;
      const [px, pz] = at(i, out);
      const [qx, qz] = [px - nx * (deep + out), pz - nz * (deep + out)];
      const [a, b] = i === 0 ? [[qx, qz], [px, pz]] : [[px, pz], [qx, qz]];
      const [y0, y1, u0] = [low[i], top[i], i === 0 ? 48 : 84];
      this.blocks.quad(
        [a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]],
        [dx * sign, 0, dz * sign],
        own,
        [u0, rowAt(y0), u0 + thick, rowAt(y0), u0 + thick, rowAt(y1), u0, rowAt(y1)],
        [y0 - foot[i], y1 - y0, y0 - foot[i], y1 - y0, y1 - foot[i], 0, y1 - foot[i], 0],
      );
      if (Math.abs(out - was) < 0.25) continue;
      const [sx, sz] = at(i, was);
      const ring = [[sx, sz], [px, pz], [qx, qz], [sx - nx * (deep + was), sz - nz * (deep + was)]];
      if (i !== 0) ring.reverse();
      this.blocks.quad(ring.flatMap(([x, z]) => [x, y0, z]), [0, out > was ? -1 : 1, 0], { ...own, under: 0, style: "plain" }, FLAT, LEDGE_LAMPS);
    }
  }

  protected bow(from: Spot, over: Spot, to: Spot, pieces = 6): Spot[] {
    return Array.from({ length: pieces + 1 }, (_, i) => {
      const t = i / pieces;
      const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
      return [from[0] * p + over[0] * q + to[0] * r, from[1] * p + over[1] * q + to[1] * r] as const;
    });
  }

  protected arc(x: number, z: number, r: number, pieces = 10, open = 100): Spot[] {
    return Array.from({ length: pieces + 1 }, (_, i) => {
      const t = (((i / pieces) * 2 - 1) * open * Math.PI) / 180;
      return [x - Math.sin(t) * r, z - Math.cos(t) * r] as const;
    });
  }

  protected line(front: readonly Spot[], y: number | ((i: number) => number), r: number, look: Look, off = 2.2): void {
    const yAt = typeof y === "number" ? (): number => y : y;
    this.shapes.tube(front.map(([x, z], i): Point3 => [x, STREET_Y + yAt(i), z - off]), r, look, 4);
  }
}
