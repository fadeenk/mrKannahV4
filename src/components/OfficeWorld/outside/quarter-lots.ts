import { beforeLake, ROW_Z } from "./layout.ts";
import { random } from "./random.ts";
import { OPEN_AIR, SITES } from "./sites.ts";
import { GRID, LAST_STREET, type Bay } from "./traffic-roads.ts";

export type Plot = { x0: number; x1: number; z0: number };
export const PLOT: Plot = { x0: -33.5, x1: 37.5, z0: -55.5 };
const GAP = { x0: -13.5, x1: 17.5 } as const;
const SHARED = 1;
const LOT = 18.4;
const REACH = 528;
export const FIRST_STREET = -4;
const COLUMNS = 4;

const [OPEN] = OPEN_AIR;
export const EYES = { x0: OPEN.min[0] - 3, x1: OPEN.max[0] + 3, z0: 0, z1: OPEN.max[2] + 3 } as const;
export const fromAir = (x0: number, x1 = x0, z0 = 0, z1 = z0): number =>
  Math.hypot(Math.max(OPEN.min[0] - x1, x0 - OPEN.max[0], 0), Math.max(OPEN.min[2] - z1, z0 - OPEN.max[2], 0));
export const REACHES = [25, 110] as const;
export const levelAt = (far: number): Level => (far < REACHES[0] ? 1 : far < REACHES[1] ? 2 : 3);

export type Kind = "ranch" | "gable" | "tall" | "desert" | "fifties" | "patio";
export type Level = 1 | 2 | 3;
export type Lot = {
  kind: Kind;
  x: number;
  wide: number;
  z: number;
  deep: number;
  into: 1 | -1;
  mirror: boolean;
  low: boolean;
  seed: number;
  wall: number;
  roof: number;
  far: number;
  level: Level;
  first: boolean;
  last: boolean;
  rank: number;
};

const avenueHalf = (i: number): number => (i === 0 ? GRID.boulevard : GRID.avenue) + GRID.walk;

function stretches(j: number): [number, number][] {
  const from = (i: number): number => GRID.x + i * GRID.dx + avenueHalf(i);
  const to = (i: number): number => GRID.x + (i + 1) * GRID.dx - avenueHalf(i + 1);
  const all: [number, number][] = [];
  for (let i = -COLUMNS; i < COLUMNS; i++) if (i !== -1 && i !== 0) all.push([from(i), to(i)]);
  if (j >= 0) all.push([from(-1), to(-1)], [from(0), to(0)]);
  else if (j === -1) all.push([from(-1), GAP.x0], [GAP.x1, to(0)]);
  else all.push([from(-1), to(0)]);
  return all;
}

type Ground = { x0: number; x1: number; z0: number; z1: number };

function isTaken({ x, wide, z, deep, into }: Lot, plot: Plot): boolean {
  const [z0, z1] = [Math.min(z, z + into * deep), Math.max(z, z + into * deep)];
  return [{ ...plot, z1: GRID.z }, ...Object.values(SITES)].some(
    (one: Ground) => Math.min(x + wide / 2, one.x1) - Math.max(x - wide / 2, one.x0) > SHARED && Math.min(z1, one.z1) - Math.max(z0, one.z0) > SHARED,
  );
}

const within = (x: number, z: number, { x0, x1, z0, z1 }: Ground): boolean => x > x0 && x < x1 && z > z0 && z < z1;

export const onSite = (x: number, z: number): boolean => Object.values(SITES).some((site) => within(x, z, site));

export const LOW = { x0: SITES.court.x0, x1: SITES.court.x1, z0: GRID.z + GRID.street, z1: SITES.court.z0, high: 5.2 } as const;
export const isLow = (x: number, z: number, room = 0): boolean => within(x, z, { x0: LOW.x0 - room, x1: LOW.x1 + room, z0: LOW.z0, z1: LOW.z1 + room });

const KINDS: readonly Kind[] = ["ranch", "gable", "tall", "desert", "fifties", "patio"];
const SHARES: readonly (readonly number[])[] = [
  [0.34, 0.24, 0.08, 0.11, 0.12, 0.11],
  [0.24, 0.2, 0.22, 0.11, 0.11, 0.12],
  [0.12, 0.13, 0.4, 0.12, 0.1, 0.13],
];

export const WALL_COLORS = 8;
export const ROOF_COLORS = 7;

const DICE = 5;

export function quarterLots(plot: Plot = PLOT): Lot[] {
  const lots: Lot[] = [];
  let place = -1;
  let behind = new Map<string, Lot>();
  for (let j = FIRST_STREET; j < LAST_STREET; j++) {
    const near = GRID.z + j * GRID.dz + GRID.street + GRID.walk;
    const beyond = GRID.z + (j + 1) * GRID.dz - GRID.street - GRID.walk;
    const deep = (beyond - near) / 2;
    behind = new Map();
    for (const into of [1, -1] as const)
      stretches(j).forEach(([x0, x1], s) => {
        const count = Math.floor((x1 - x0) / LOT);
        const wide = (x1 - x0) / count;
        let last: Lot | undefined;
        for (let k = 0; k < count; k++) {
          const x = x0 + (k + 0.5) * wide;
          const z = into === 1 ? near : beyond;
          place++;
          const dice = Array.from({ length: DICE }, random(2207, place * DICE));
          const middle = z + (into * deep) / 2;
          const away = Math.hypot(x, middle);
          const back = behind.get(`${s},${k}`);
          if (away > REACH || Math.max(near, beyond) > ROW_Z) {
            last = undefined;
            continue;
          }
          if (beforeLake(x - wide / 2, middle, deep / 2) || beforeLake(x + wide / 2, middle, deep / 2)) continue;
          const aside = Math.abs(x - GRID.x) / Math.max(30, middle);
          const shares = SHARES[aside > 0.62 ? 2 : aside > 0.4 ? 1 : 0];
          const low = isLow(x, middle);
          const taken = [last?.kind, back?.kind, ...(low ? ["tall"] : [])];
          let left = dice[0] * KINDS.reduce((sum, kind, n) => sum + (taken.includes(kind) ? 0 : shares[n]), 0);
          let kind: Kind = "ranch";
          for (const [n, one] of KINDS.entries()) {
            if (taken.includes(one)) continue;
            kind = one;
            left -= shares[n];
            if (left <= 0) break;
          }
          const other = (dice_: number, many: number, a?: number, b?: number): number => {
            let n = Math.floor(dice_ * many);
            while (n === a || n === b) n = (n + 1) % many;
            return n;
          };
          const far = fromAir(x - wide / 2, x + wide / 2, Math.min(z, z + into * deep), Math.max(z, z + into * deep));
          const lot: Lot = {
            kind,
            x,
            wide,
            z,
            deep,
            into,
            mirror: last ? (dice[1] < 0.7 ? !last.mirror : last.mirror) : dice[1] < 0.5,
            low,
            seed: dice[2],
            wall: other(dice[3], WALL_COLORS, last?.wall, back?.wall),
            roof: other(dice[4], ROOF_COLORS, last?.roof, back?.roof),
            far,
            level: levelAt(far),
            first: !last || isTaken(last, plot),
            last: into === -1 && (!back || isTaken(back, plot)),
            rank: 0,
          };
          lots.push(lot);
          last = lot;
          if (into === 1) behind.set(`${s},${k}`, lot);
        }
      });
  }
  lots.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z)).forEach((lot, rank) => (lot.rank = rank));
  return lots.filter((lot) => !isTaken(lot, plot));
}

export const GARAGE = { off: 5, from: 6 } as const;

export function drives(plot: Plot = PLOT): Bay[] {
  const bays: Bay[] = [];
  for (const { x, z, into, mirror, far, rank } of quarterLots(plot)) {
    const [home, second, backward, slip] = Array.from({ length: 4 }, random(515, rank * 4));
    if (far > 330 || home > 0.72) continue;
    const middle = x + (mirror ? 1 : -1) * GARAGE.off;
    const heading = (into === 1) === backward < 0.7 ? 1 : 3;
    const at = z + into * (3.15 + (slip - 0.5) * 0.5);
    if (second < 0.36) bays.push({ x: middle - 1.4, z: at, heading }, { x: middle + 1.4, z: z + into * 3.1, heading });
    else bays.push({ x: middle + (second < 0.7 ? 1.3 : -1.3), z: at, heading });
  }
  return bays;
}
