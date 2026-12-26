import { Color, type BufferGeometry } from "three";
import { KeyWriter, type Skin } from "./key-writer.ts";
import { standOf, STREET_Y } from "./layout.ts";
import { m } from "./row-writer.ts";
import type { Point3 } from "./shape-writer.ts";

export const TURN = 240;
export const CABINS = 28;
export const AXLE = m(88.4);
export const RIM = m(70.3);
export const CABIN_AT = m(75.9);
export const CABIN = m(3.3);
const HUB = m(15.2);

export const WHEEL = { steel: 0, rim: 1, cabin: 2, leg: 3, hub: 4 } as const;

const TAU = Math.PI * 2;
const WHITE = new Color("#e9ecee");
const on = (angle: number, r: number, z = 0): Point3 => [Math.cos(angle) * r, Math.sin(angle) * r, z];

export function axle(): Point3 {
  const { x, z } = standOf("wheel");
  return [x, STREET_Y + AXLE, z];
}

export function wheelPlan(): { geometry: BufferGeometry; triangles: number } {
  const w = new KeyWriter();
  const turns = [0, 0, 1] as const;

  const around = 168;
  const rim: Skin = { color: WHITE, kind: WHEEL.rim, arm: turns, cell: (u, v) => [v * TAU, u, 0, 0] };
  const section = [[-0.5, 0.95], [0.42, 0.95], [0.56, 0.6], [0.56, -0.6], [0.42, -0.95], [-0.5, -0.95]] as const;
  w.loft(Array.from({ length: around + 1 }, (_, i) => section.map(([r, z]) => on((i / around) * TAU, RIM + r, z))), rim);

  const steel: Skin = { color: WHITE, kind: WHEEL.steel, arm: turns };
  for (let i = 0; i < CABINS; i++) {
    const at = ((i + 0.5) / CABINS) * TAU;
    for (const side of [-1, 1]) w.tube([on(at + side * 0.034, RIM + 0.4), on(at + side * 0.018, CABIN_AT - 0.4)], 0.27, steel, 4);
    const [cx, cy] = on(at, CABIN_AT);
    w.ball([0, 0, 0], CABIN, { color: WHITE, kind: WHEEL.cabin, arm: [cx, cy, 0], cell: (u, v) => [u, v, (i + 0.5) / CABINS, 0] }, 16, 10);
  }

  const round = (z0: number, z1: number, r0: number, r1: number, skin: Skin, sides = 20): void =>
    w.loft([[z0, r0], [z1, r1]].map(([z, r]) => Array.from({ length: sides }, (_, i): Point3 => on((i / sides) * TAU, r, z))), skin);
  const hub: Skin = { color: WHITE, kind: WHEEL.hub };
  round(-HUB, HUB, 1.15, 1.15, hub);
  for (const [z, r] of [[-HUB + 0.7, 2.3], [HUB - 0.7, 2.3]] as const) {
    round(z - 0.45, z - 0.44, 0.1, r, hub);
    round(z - 0.44, z + 0.44, r, r, hub);
    round(z + 0.44, z + 0.45, r, 0.1, hub);
  }

  const leg: Skin = { color: WHITE, kind: WHEEL.leg, cell: (u, v) => [u, v, 0, 0] };
  const foot = -AXLE + 1;
  for (const z of [-1, 1])
    for (const side of [-1, 1]) w.tube([[side * 12.4, foot, z * (HUB + 1.6)], [side * 6.4, foot / 2, z * (HUB + 0.7)], [side * 0.75, -0.4, z * (HUB - 0.4)]], (t) => 0.86 - t * 0.14, leg, 10);
  w.tube([[0, foot + 5, -m(68)], [0, -0.4, -HUB]], 0.72, leg, 10);
  return { geometry: w.geometry(true), triangles: w.triangles };
}

export type Cable = readonly [from: Point3, to: Point3];

export function cables(): Cable[] {
  return Array.from({ length: CABINS * 4 }, (_, i): Cable => {
    const at = ((i + 0.5) / (CABINS * 4)) * TAU;
    const side = i % 2 ? 1 : -1;
    const start = at + (i % 4 < 2 ? 0.42 : -0.42);
    return [on(start, 2.2, side * (HUB - 0.7)), on(at, RIM - 0.45, side * 0.3)];
  });
}
