import { LAKE, lakeMiddle, WATER_Y } from "../outside/lake-plan.ts";
import { STREET_Y } from "../outside/layout.ts";

export type Eye = { x: number; y: number; z: number; yaw: number; pitch: number };

export const GOING = 6;
const NEAREST = 82;
const FILLS = 0.92;
const WIDEST = -(LAKE.front + LAKE.back) / 2;
const WAY = { first: 38, second: 45.5, arrival: 36, overHouses: 27 } as const;
const LEAVES = 39;
const LANDS = 118;
const LOWEST = 13.5;
const AIM = { arrival: 19, finale: 24.5, before: 14 } as const;
const SINKS = [4.4, 33] as const;
const ASIDE = 9;
const SHORE = [292, 322] as const;
const GATE = { low: 1.42, high: 1.95, z: 1.45 } as const;
const OUTSIDE = { x: 1.5, y: 1.6, z: 0.95 } as const;
const INSIDE_Z = 0.25;
const TURNS = 2.4;
const TURNS_MORE = 0.55;

const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
const share = (v: number, [from, to]: readonly [number, number]): number => Math.min(1, Math.max(0, (v - from) / (to - from)));
const soft = (t: number): number => t * t * t * (t * (t * 6 - 15) + 10);

export const distanceFor = (across: number): number => Math.max(NEAREST, LAKE.half / (FILLS * across) + WIDEST);

function before(t: number, across: number): { x: number; y: number; z: number } {
  const lake = lakeMiddle();
  const distance = distanceFor(across);
  const z = lake.z - distance;
  const low = mix(STREET_Y + WAY.overHouses, WATER_Y + LOWEST, soft(share(z, SHORE)));
  const sunk = soft(share(t, SINKS));
  const aside = ASIDE * (NEAREST / distance) ** 5 * Math.sin(Math.PI * soft(share(t, [GOING, SINKS[1]])));
  return { x: lake.x + aside, y: mix(STREET_Y + WAY.arrival, low, sunk), z };
}

function lookFrom(at: { x: number; y: number; z: number }, t: number): Eye {
  const lake = lakeMiddle();
  const aim = {
    x: mix(lake.x, at.x, 0.25),
    y: WATER_Y + mix(AIM.arrival, AIM.finale, soft(share(t, SINKS))),
    z: lake.z - AIM.before,
  };
  const [dx, dy, dz] = [aim.x - at.x, aim.y - at.y, aim.z - at.z];
  return { ...at, yaw: Math.PI + Math.atan2(dx, dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

export function showEye(from: Eye, t: number, across: number): Eye {
  const end = before(t, across);
  const start = from.z < INSIDE_Z ? { ...from, ...OUTSIDE } : from;
  const s = soft(share(t, [0, GOING]));
  const p0 = { x: start.x, y: start.z < GATE.z ? Math.min(GATE.high, Math.max(GATE.low, start.y)) : start.y, z: start.z };
  const arrival = STREET_Y + WAY.arrival;
  const p1 = { x: mix(p0.x, end.x, 0.2), y: STREET_Y + WAY.first, z: p0.z + LEAVES };
  const p2 = { x: end.x, y: STREET_Y + WAY.second, z: end.z - LANDS };
  const [a, b, c, d] = [(1 - s) ** 3, 3 * s * (1 - s) ** 2, 3 * s * s * (1 - s), s ** 3];
  const along = (k: "x" | "y" | "z", last: number): number => a * p0[k] + b * p1[k] + c * p2[k] + d * last;
  const at = { x: along("x", end.x), y: along("y", arrival) + end.y - arrival, z: along("z", end.z) };
  at.y += (start.y - p0.y) * (1 - share(at.z, [start.z, GATE.z]));

  const eye = lookFrom(at, t);
  const turn = eye.yaw - start.yaw - Math.PI * 2 * Math.round((Math.PI - start.yaw) / (Math.PI * 2));
  const turned = soft(share(t, [0, TURNS + TURNS_MORE * Math.abs(turn)]));
  return { ...eye, yaw: start.yaw + turn * turned, pitch: mix(start.pitch, eye.pitch, turned) };
}

export function stillEye(across: number): Eye {
  const middle = (SINKS[0] + SINKS[1]) / 2;
  return lookFrom({ ...before(middle, across), x: lakeMiddle().x }, middle);
}
