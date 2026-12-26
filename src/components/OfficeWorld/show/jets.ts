/** The nozzles of the lake and the flight of their water, as plain numbers. Metres as drawn, from the lake's middle. */

export const GROUPS = ["line", "outer", "inner", "crown", "centre", "left", "right"] as const;
export type JetGroup = (typeof GROUPS)[number];

export type Jet = {
  group: JetGroup;
  x: number;
  z: number;
  /** Its place in the group: -1 to 1 along the line, 0 to 1 round a ring. */
  at: number;
  /** The way that its water leans when the score says "out", and the way it swings. */
  out: readonly [number, number];
  aside: readonly [number, number];
};

type Ring = { x: number; z: number; r: number; share: number };
type RingName = Exclude<JetGroup, "line">;

/** Shares of all jets. What is left stands in the line. */
export const RINGS: Record<RingName, Ring> = {
  centre: { x: 0, z: -6, r: 3.4, share: 0.075 },
  crown: { x: 0, z: -6, r: 8.4, share: 0.1 },
  inner: { x: 0, z: -6, r: 11.8, share: 0.14 },
  outer: { x: 0, z: -6, r: 16.6, share: 0.2 },
  left: { x: 29.5, z: -5, r: 5.6, share: 0.0835 },
  right: { x: -29.5, z: -5, r: 5.6, share: 0.0835 },
};
/** The long curve before the rings, open toward the back. */
export const LINE = { half: 46, z: -31, bend: 12 } as const;
export const lineZ = (x: number): number => LINE.z + (x / LINE.half) ** 2 * LINE.bend;

function ring(group: RingName, count: number): Jet[] {
  const { x, z, r } = RINGS[group];
  return Array.from({ length: count }, (_, i) => {
    const turn = (i + 0.5) / count;
    const [c, s] = [Math.cos(turn * Math.PI * 2), Math.sin(turn * Math.PI * 2)];
    return { group, x: x + c * r, z: z + s * r, at: turn, out: [c, s], aside: [-s, c] };
  });
}

/** `count` jets for this device, group after group. */
export function jetsFor(count: number): Jet[] {
  const rings = (Object.keys(RINGS) as RingName[]).flatMap((group) => ring(group, Math.max(6, Math.round(RINGS[group].share * count))));
  const left = Math.max(12, count - rings.length);
  const line = Array.from({ length: left }, (_, i): Jet => {
    const at = (i / (left - 1)) * 2 - 1;
    const x = at * LINE.half;
    const slope = (2 * x * LINE.bend) / LINE.half ** 2;
    const long = Math.hypot(1, slope);
    return { group: "line", x, z: lineZ(x), at, out: [slope / long, -1 / long], aside: [1 / long, slope / long] };
  });
  return [...line, ...rings];
}

/**
 * Flight of a drop: it goes up without loss and comes down against the air. Weaker than the real 9.81 because the
 * row stands at half size, stronger than half of it because the water should answer the music.
 */
export const FALL = 6;
/** Metres a second at which falling water stops to get faster. */
export const SINKS = 7.5;
const BRAKE = FALL / SINKS;

export const speedFor = (high: number): number => Math.sqrt(2 * FALL * Math.max(0, high));
export const highAt = (speed: number): number => (speed * speed) / (2 * FALL);
export const climbs = (speed: number): number => speed / FALL;

/** Height over the nozzle and the way aside, in shares of the lean, `age` seconds after the launch. */
export function dropAt(speed: number, age: number): { y: number; aside: number } {
  const up = Math.min(age, climbs(speed));
  const down = Math.max(0, age - climbs(speed));
  const slowed = (1 - Math.exp(-BRAKE * down)) / BRAKE;
  return { y: speed * up - (FALL * up * up) / 2 - SINKS * (down - slowed), aside: speed * (up + slowed) };
}

/** Seconds from the launch until the water is back on the lake. */
export function airTime(speed: number): number {
  const high = highAt(speed);
  let down = high / SINKS + 0.5 / BRAKE;
  for (let k = 0; k < 6; k++) down = high / SINKS + (1 - Math.exp(-BRAKE * down)) / BRAKE;
  return climbs(speed) + down;
}
