import { Color, type BufferGeometry } from "three";
import { RAIL, SCONCE, SCONCE_WATTS, SLAB as ROOF_SLAB, TABLE } from "./balcony-layout.ts";
import { ceilingAt, CLAY, DARK, floorAt, BONE, BRONZE, CEDAR, GRAVEL, GROUND, HouseKit, PAVER, paving, plain, SAND, SLAB, slats, stone, stucco, type Bay } from "./house-kit.ts";
import { ALL, graze, HouseWriter, NO_LAMP, PART, Side, type Lamp, type Look, type Solid } from "./house-writer.ts";
import { FLOORS_DOWN, SLAB_Y, STREET_Y } from "./layout.ts";
import { PLOT } from "./quarter-lots.ts";

/**
 * Our own house around the piece that the balcony part models: a modern house of the desert. The balcony's floor is
 * the last one, under one slim roof. From there the house steps down to both sides in terraces, stands on a base of
 * stone with a front garden, and lower houses lead on to the low roofs of the quarter. The sizes around the balcony
 * are those of design/office/next/parts/balcony.py, so the two meet at the piers and the slabs.
 */

export const WALL_Z = 0.19;
/** The stone piers stand out this far. Between them everything lies back, because the drone flies before them. */
const PIER = 0.12;
/** The two piers beside the balcony: the balcony part brings them for its own floor. */
const OURS = [
  [-0.1, 0.225],
  [3.075, 3.4],
] as const;
/** The high part, and its floors over the base of stone. */
const TOWER = { x0: -5, x1: 9, z0: -16 } as const;
const BASE = GROUND + 1;
const FIRST = BASE + 1;
const ROOF_Y = 2.8;

type Wing = { x0: number; x1: number; z0: number; z1: number; to: number };
const LEFT: Wing = { x0: -15.5, x1: -5, z0: -14, z1: 1.3, to: -2 };
const LOW_LEFT: Wing = { x0: -23, x1: -15.5, z0: -13, z1: -0.6, to: GROUND + 2 };
const RIGHT: Wing = { x0: 9, x1: 19.4, z0: -14, z1: 0.9, to: Math.max(-4, Math.min(-3, GROUND + 3)) };
const LOW_RIGHT: Wing = { x0: 19.4, x1: 27, z0: -13, z1: 2, to: GROUND + 1 };

/** Plainer houses beside ours and behind it, with their floors. */
const NEIGHBOURS = [
  [-32.9, -25.1, -13, -1.4, 3, SAND],
  [29.1, 36.9, -13, -1, 3, BONE],
  [-31, -15, -46, -33, 4, BONE],
  [13, 32, -46, -33, 3, CLAY],
] as const;
/** The room on the roof of such a house. */
const attic = (x0: number, x1: number, z0: number, z1: number) => ({ x0: x0 + 1.2, x1: x1 - 1.6, z0: z0 + 1, z1: z1 - 3.4 });

/** What throws the house's shadow on the quarter, metres over the street. */
export const MASSES: readonly { x0: number; x1: number; z0: number; z1: number; high: number }[] = [
  { ...TOWER, z1: WALL_Z, high: ROOF_Y + 0.2 - STREET_Y },
  ...[LEFT, LOW_LEFT, RIGHT, LOW_RIGHT].map((wing) => ({ ...wing, high: floorAt(wing.to + 1) + 0.9 - STREET_Y })),
  ...NEIGHBOURS.flatMap(([x0, x1, z0, z1, floors]) => {
    const top = floorAt(GROUND + floors) - STREET_Y;
    return [
      { x0, x1, z0, z1, high: top + 0.9 },
      { ...attic(x0, x1, z0, z1), high: top + 2.6 },
    ];
  }),
];

const WARM = new Color(1, 0.62, 0.3);

export class HousePlan extends HouseKit {
  constructor() {
    super(new HouseWriter());
  }

  /** Plain walls and the shadow of a volume whose front is made elsewhere. */
  private body(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, look: Look, sides: { left?: boolean; right?: boolean }): void {
    this.w.box(x0, x1, y0, y1, z0, z1, look, { left: sides.left, right: sides.right, back: true }, false);
    this.w.shade(x0, x1, y0, y1, z0, z1 - 1.6);
  }

  private *tower(): Generator<void> {
    const { w } = this;
    const { x0, x1, z0 } = TOWER;
    const wall = stucco(BONE);
    const front = new Side(w, 0, WALL_Z, 0, 1);
    const isNear = (j: number): boolean => j >= -2;
    // The walls of our own room reach to x = -0.19.
    const left: Bay = { u0: -4.6, u1: -0.2, kind: "loggia" };
    const right: Bay = { u0: 4.75, u1: 8.6, kind: "loggia" };

    for (let j = FIRST; j <= 0; j++) {
      const near = isNear(j);
      const [y0, y1] = [floorAt(j), ceilingAt(j)];
      const holes: [number, number, number, number][] = [
        [left.u0, left.u1, y0, y1],
        [right.u0, right.u1, y0, y1],
        // The balcony part brings the wall of our own floor.
        j === 0 ? [OURS[0][0], OURS[1][1], SLAB_Y, ROOF_Y] : [OURS[0][1], OURS[1][0], y0, y1],
        [OURS[1][1], right.u0, y0 - 0.02, y1],
      ];
      front.wall(x0, x1, j === FIRST ? y0 - 0.02 : y0 - SLAB, y1, holes, wall, 1.6);
      const leftScreen = j === -1 ? ([0, 0.3] as const) : j === -3 ? ([0.62, 0.95] as const) : undefined;
      const rightScreen = j === -2 ? ([0.55, 0.92] as const) : j === FIRST ? ([0, 0.36] as const) : undefined;
      this.loggia(front, { ...left, screen: leftScreen, use: j >= -1 ? 1 : undefined, edge: j === FIRST ? "none" : "planter" }, j, wall, near, { left: j >= LEFT.to + 1 });
      yield;
      this.loggia(front, { ...right, screen: rightScreen, use: j === 0 ? 2 : undefined, edge: j === FIRST ? "none" : "planter" }, j, wall, near, { right: j >= RIGHT.to + 1 });
      yield;
      if (j < 0) {
        this.loggia(front, { u0: OURS[0][1], u1: OURS[1][0], kind: "loggia", deep: 0.62, edge: "none" }, j, wall, near);
        if (j > FIRST) this.balcony(j, near);
      }
      // Slab edges stand out a little, with a bronze strip where the rain lets go.
      if (j > FIRST)
        for (const [a, b] of [
          [left.u0, left.u1],
          [right.u0, right.u1],
        ]) {
          front.box(a, b, y0 - SLAB + 0.02, y0 + 0.03, -0.02, 0.09, stucco(BONE), true);
          front.box(a, b, y0 - SLAB, y0 - SLAB + 0.02, 0, 0.1, plain(BRONZE), false);
        }
      if (j >= LEFT.to + 1) this.corner(x0, left.u0, WALL_Z - 1.35, WALL_Z - 0.4, j, -1, wall, near);
      if (j >= RIGHT.to + 1) this.corner(right.u1, x1, WALL_Z - 1.35, WALL_Z - 0.4, j, 1, wall, near);
      yield;
    }

    // Piers of stone from the base to the roof, with a lamp in the ground before each.
    const from = floorAt(FIRST);
    const lit = (a: number, b: number): Look => stone(graze((a + b) / 2, from, 1000, 5.2));
    for (const [a, b, inward] of [
      // A hair wider than the walls that they stand before.
      [x0 - 0.004, left.u0 + 0.004, 0.4],
      [right.u1 - 0.004, x1 + 0.004, 0.4],
      [...OURS[0], 0],
      [...OURS[1], 0],
    ]) {
      const ours = inward === 0;
      w.box(a, b, from, ours ? SLAB_Y : ROOF_Y, WALL_Z - inward, WALL_Z + PIER, lit(a, b), { front: true, left: true, right: true, back: !ours, top: true });
      w.box((a + b) / 2 - 0.09, (a + b) / 2 + 0.09, from, from + 0.03, WALL_Z + PIER + 0.1, WALL_Z + PIER + 0.24, { part: PART.lamp, color: WARM, use: 1 }, { top: true, front: true }, false);
    }
    this.climbing(front);
    yield;

    // The two sides, where they rise over the terraces.
    const door: Bay = { u0: 6.4, u1: 11, kind: "door", deep: 0.3, hood: 0.9 };
    const leftBays = (j: number): Bay[] => (j === LEFT.to + 1 ? [{ u0: 2, u1: 3.4, kind: "slot" }, door] : [{ u0: 2, u1: 3.4, kind: "slot" }, { u0: 6.4, u1: 11, kind: "window", hood: 0.5 }]);
    const leftSide = new Side(w, x0, z0, -1, 0);
    const deep = WALL_Z - z0;
    this.storeys(leftSide, 0, deep - 1.35, LEFT.to + 1, 0, wall, leftBays, isNear, 0.3);
    const rightSide = new Side(w, x1, WALL_Z, 1, 0);
    this.storeys(rightSide, 1.35, deep, RIGHT.to + 1, 0, wall, (j) => [{ u0: 3.2, u1: 7.2, kind: j === RIGHT.to + 1 ? "door" : "window", hood: j === RIGHT.to + 1 ? 0.9 : 0.5, deep: 0.3 }, { u0: 10, u1: 11.2, kind: "slot" }], isNear, 0.3);
    for (const [s, a, b, low] of [
      [leftSide, deep - 1.35, deep, LEFT.to + 1],
      [rightSide, 0, 1.35, RIGHT.to + 1],
    ] as const)
      for (let j = low; j <= 0; j++) {
        s.face(a, b, floorAt(j) - SLAB, floorAt(j), 0, wall);
      }
    for (const s of [leftSide, rightSide]) s.face(0, deep, ceilingAt(0), ROOF_Y, 0, wall);
    w.box(x0, x1, STREET_Y, ROOF_Y, z0, 0, wall, { back: true }, false);
    w.box(x0, x1, STREET_Y, floorAt(LEFT.to + 1), z0, LEFT.z0, wall, { left: true }, false);
    w.box(x0, x1, STREET_Y, floorAt(RIGHT.to + 1), z0, RIGHT.z0, wall, { right: true }, false);
    w.shade(x0, x1, STREET_Y, ROOF_Y, z0, WALL_Z - 1.6);
    front.wall(x0, x1, ceilingAt(0), ROOF_Y, [[OURS[0][0], OURS[1][1], SLAB_Y, ROOF_Y]], wall, 1.6);
    this.roof();
  }

  /** The balconies below ours, with the same slab and railing. */
  private balcony(j: number, near: boolean): void {
    const { w } = this;
    const y = floorAt(j);
    const { x0, x1, edge } = ROOF_SLAB;
    const lit = this.rnd() < 0.6;
    const lamp: Lamp = [1.65, y + 2.5, 0.9, lit ? 9 : 0];
    w.box(x0, x1, y - SLAB, y, WALL_Z - 0.62, edge, stucco(BONE, NO_LAMP), { left: true, right: true });
    w.quad([x0, y - SLAB, WALL_Z, x1, y - SLAB, WALL_Z, x1, y - SLAB, edge, x0, y - SLAB, edge], [0, -1, 0], slats(CEDAR, 2, [1.65, y - 0.35, 0.9, lit ? 3 : 0]));
    w.box(x0 - 0.004, x1 + 0.004, y - SLAB - 0.002, y + 0.004, edge, edge + 0.01, plain(BRONZE), ALL, false);
    w.quad([x0, y, edge, x1, y, edge, x1, y, WALL_Z, x0, y, WALL_Z], [0, 1, 0], paving(PAVER, lamp, 0.4));
    const front = new Side(w, 0, RAIL.z, 0, 1);
    this.railing(front, RAIL.x0 - 0.03, RAIL.x1 + 0.03, y, 0, near, 0.1, lamp);
    const reach = RAIL.z - WALL_Z;
    this.railing(new Side(w, RAIL.x0, WALL_Z, -1, 0), 0, reach, y, 0, near, 0.1, lamp);
    this.railing(new Side(w, RAIL.x1, RAIL.z, 1, 0), 0, reach, y, 0, near, 0.1, lamp);
    const right = this.rnd() < 0.5;
    this.trough(front, right ? 1.75 : 0.42, right ? 2.9 : 1.55, y, -0.42, -0.08, 0.36, plain(BRONZE, lamp), 0, near, 0.2);
    if (this.rnd() < 0.6) this.lounger(right ? 0.95 : 2.35, y, 0.62, 0.72, lamp, true);
    else this.pot(right ? 0.7 : 2.6, y, 0.6, 0.19, lamp, 0.9);
  }

  /** The piece of wall between our balcony and the next loggia: joints, a lamp that shines up and down, a climber. */
  private climbing(front: Side): void {
    const { w } = this;
    const [a, b] = [OURS[1][1], 4.75];
    const x = SCONCE[0];
    for (let j = FIRST; j <= 0; j++) {
      const y = floorAt(j);
      const middle = y - floorAt(0) + SCONCE[1];
      const glow: Lamp = [x, middle, SCONCE[2], SCONCE_WATTS];
      // Two faces, so that the lamp's own body hides the light behind it.
      for (const [low, high] of [
        [y - 0.02, middle],
        [middle, ceilingAt(j)],
      ])
        w.quad([a, low, WALL_Z, b, low, WALL_Z, b, high, WALL_Z, a, high, WALL_Z], [0, 0, 1], stucco(BONE, glow));
      w.shade(a, b, y - 0.02, ceilingAt(j), WALL_Z - 1.6, WALL_Z);
      front.box(x - 0.05, x + 0.05, middle - 0.16, middle + 0.16, 0, 0.012, plain(BRONZE), false);
      w.drum(x, WALL_Z + 0.06, middle - 0.14, middle + 0.14, 0.036, 0.036, 14, plain(BRONZE));
      for (const [at, up] of [
        [middle - 0.141, -1],
        [middle + 0.141, 1],
      ])
        w.quad([x - 0.024, at, WALL_Z + 0.036, x + 0.024, at, WALL_Z + 0.036, x + 0.024, at, WALL_Z + 0.084, x - 0.024, at, WALL_Z + 0.084], [0, up, 0], { part: PART.lamp, color: WARM, use: 1 });
      w.quad([a, y - 0.012, WALL_Z + 0.002, b, y - 0.012, WALL_Z + 0.002, b, y, WALL_Z + 0.002, a, y, WALL_Z + 0.002], [0, 0, 1], plain(DARK));
    }
    const low = floorAt(FIRST);
    this.plants.climber(a + 0.05, a + 0.82, low + 0.5, floorAt(-1) - 0.3, WALL_Z, NO_LAMP);
    this.plants.vine(a + 0.06, a + 0.74, floorAt(-1) - 0.5, 1.75, WALL_Z, [...SCONCE, SCONCE_WATTS]);
    front.box(a + 0.1, a + 0.8, low, low + 0.5, 0, 0.5, stone(), true);
  }

  /** The slim roof over our floor, and what stands on it. Before the balcony it reaches as far as the balcony's own slab. */
  private roof(): void {
    const { w } = this;
    const { x0, x1, z0 } = TOWER;
    this.slimRoof(x0, x1, ROOF_Y, z0, WALL_Z, 0.9, 0.17, 0.18);
    const top = ROOF_Y + 0.18;
    const { x0: a, x1: b, edge } = ROOF_SLAB;
    w.quad([a, ROOF_Y + 0.012, edge, b, ROOF_Y + 0.012, edge, b, ROOF_Y + 0.012, WALL_Z, a, ROOF_Y + 0.012, WALL_Z], [0, 1, 0], { part: PART.paving, color: GRAVEL, use: 1 });
    for (const [p, q, r, s] of [
      [a, b, edge - 0.03, edge + 0.004],
      [a - 0.004, a + 0.03, WALL_Z, edge],
      [b - 0.03, b + 0.004, WALL_Z, edge],
    ])
      w.box(p, q, ROOF_Y + 0.005, ROOF_Y + 0.05, r, s, plain(BRONZE));

    // Light for the stairs: a tower of stone behind, with a slit that glows.
    const stairs = { x0: 5.1, x1: 8.2, z0: -9, z1: -4.6 };
    const high = top + 2.75;
    w.box(stairs.x0, stairs.x1, top, high, stairs.z0, stairs.z1, stone(graze(6.65, top, 1.2, 1.6)), { ...ALL, under: false });
    w.box(stairs.x0 + 0.5, stairs.x0 + 0.72, top + 0.3, high - 0.3, stairs.z1, stairs.z1 + 0.02, { part: PART.lamp, color: WARM, use: 0.35 }, { front: true }, false);
    this.slimRoof(stairs.x0, stairs.x1, high, stairs.z0, stairs.z1, 0.35, 0.8, 0.1);
    this.pergola(-4.2, 2.6, -8.4, -4.2, top, 2.3, [-0.8, top + 2.2, -6.2, 20]);
    // Troughs at the edge, a skylight, and gravel between them.
    const front = new Side(w, 0, WALL_Z, 0, 1);
    this.trough(front, -4.3, -0.6, top, -1.5, -1, 0.34, plain(BRONZE), 0, true, 0.1);
    this.trough(front, 4.9, 8.2, top, -1.5, -1, 0.34, plain(BRONZE), 0, true, 0.1);
    w.box(0.7, 3.1, top, top + 0.24, -2.9, -1.3, plain(BRONZE), { ...ALL, under: false });
    w.quad([0.78, top + 0.246, -1.38, 3.02, top + 0.246, -1.38, 3.02, top + 0.246, -2.82, 0.78, top + 0.246, -2.82], [0, 1, 0], { part: PART.lamp, color: WARM, use: 0.12 });
  }

  /** The base: two floors of stone before the tower, with the way in between them and a terrace on top. */
  private base(): void {
    const { w } = this;
    const { x0, x1 } = TOWER;
    const z = 2.2;
    const top = floorAt(FIRST);
    const front = new Side(w, 0, z, 0, 1);
    const hole = [0.3, 6.3, STREET_Y, top - 0.75] as const;
    const wall = stone(graze(-4.4, STREET_Y + 0.05, 1.35, 2.7));
    front.wall(x0, x1, STREET_Y, top + 0.12, [hole], wall, 2);
    w.box(x0, x1, STREET_Y, top + 0.12, LEFT.z1, z, wall, { left: true }, false);
    w.box(x0, x1, STREET_Y, top + 0.12, RIGHT.z1, z, wall, { right: true }, false);
    const hall: Lamp = [3.3, hole[3] - 0.25, 1.1, 60];
    front.reveal(hole[0], hole[1], STREET_Y, hole[3], 2, stone(hall, 0.7), paving(PAVER, hall, 1), slats(CEDAR, 2, hall));
    const floor = STREET_Y + 0.02;
    this.glazing(front, hole[0], hole[1], floor, hole[3], -2, floor, 4, false, 6, hall, { half: 3, tall: 5.1, deep: 7 });
    front.box(hole[0], hole[1], floor + 2.5, floor + 2.62, -2, -1.9, plain(BRONZE, hall), false);
    // Stone on top of the base ends in a bronze strip; behind it lies the terrace of the first floor.
    front.box(x0, x1, top + 0.12, top + 0.16, -0.32, 0.03, plain(BRONZE), true, true);
    w.quad([x0, top + 0.01, z, x1, top + 0.01, z, x1, top + 0.01, WALL_Z - 1.6, x0, top + 0.01, WALL_Z - 1.6], [0, 1, 0], paving(PAVER, NO_LAMP, 0.35));
    w.shade(x0, x1, STREET_Y, top, WALL_Z - 1.6, WALL_Z);
    this.trough(front, x0 + 0.05, 0.1, top + 0.01, -0.85, -0.34, 0.44, stucco(BONE), 0, false, 0.3);
    this.trough(front, 3.5, x1 - 0.05, top + 0.01, -0.85, -0.34, 0.44, stucco(BONE), 0, false, 0.3);
    this.railing(front, x0, x1, top + 0.01, -0.28, false);

    // A roof as thin as a leaf over the way in.
    const [a, b, c] = [-0.5, 7, 4.5];
    const y = STREET_Y + 3.05;
    const lamp: Lamp = [3.3, y - 0.1, 3.4, 22];
    w.box(a, b, y, y + 0.15, 0.4, c, plain(BRONZE), { ...ALL, under: false });
    w.quad([a, y, 0.4, b, y, 0.4, b, y, c, a, y, c], [0, -1, 0], slats(CEDAR, 2, lamp));
    for (const x of [a + 0.3, b - 0.4]) w.box(x, x + 0.1, STREET_Y, y, c - 0.5, c - 0.4, plain(BRONZE, lamp));
    for (let x = a + 0.9; x < b - 0.4; x += 1.15) w.quad([x - 0.06, y - 0.004, 3.34, x + 0.06, y - 0.004, 3.34, x + 0.06, y - 0.004, 3.46, x - 0.06, y - 0.004, 3.46], [0, -1, 0], { part: PART.lamp, color: WARM, use: 1 });
  }

  /**
   * A lower part of the house with its own colour and, on its roof, a terrace. `open` names the sides that stand free;
   * `before` the depth from which a side shows that leans against another part, and `over` the lamp over its roof,
   * as high as it hangs over the floor.
   */
  private wing({ x0, x1, z0, z1, to }: Wing, wall: Look, bays: (j: number) => readonly Bay[], open: { left?: boolean; right?: boolean }, before: { left?: number; right?: number } = {}, from = GROUND, over?: Lamp): number {
    const { w } = this;
    const top = floorAt(to + 1);
    const front = new Side(w, 0, z1, 0, 1);
    this.storeys(front, x0, x1, from, to, wall, bays, () => false);
    if (from === GROUND) front.wall(x0, x1, STREET_Y, floorAt(GROUND) - SLAB, [], wall, 1.6);
    front.wall(x0, x1, ceilingAt(to), top + 0.42, [], wall, 0.24);
    this.body(x0, x1, STREET_Y, top, z0, z1, wall, open);
    for (const [is, x] of [
      [open.left, x0],
      [open.right, x1],
    ] as const) {
      if (is === undefined) continue;
      w.box(x === x0 ? x0 : x1 - 0.24, x === x0 ? x0 + 0.24 : x1, top - 0.1, top + 0.42, z0, z1 - 0.24, wall, { left: true, right: true, top: true });
    }
    w.box(x0, x1, top - 0.1, top + 0.42, z1 - 0.24, z1, wall, { back: true, top: true, left: true, right: true }, false);
    for (const side of ["left", "right"] as const) {
      const z = before[side];
      if (z === undefined) continue;
      w.box(x0, x1, STREET_Y, top - 0.1, z, z1, wall, { [side]: true }, false);
      const [a, b] = side === "left" ? [x0, x0 + 0.24] : [x1 - 0.24, x1];
      if (z < z1 - 0.24) w.box(a, b, top - 0.1, top + 0.42, z, z1 - 0.24, wall, { left: true, right: true, top: true });
    }
    front.box(x0 - 0.02, x1 + 0.02, top + 0.42, top + 0.45, -0.27, 0.03, plain(BRONZE), false, true);
    w.quad([x0, top, z1, x1, top, z1, x1, top, z0, x0, top, z0], [0, 1, 0], paving(PAVER, over ? [over[0], top + over[1], over[2], over[3]] : NO_LAMP, 0.04));
    this.railing(front, x0, x1, top, -0.12, false, 0.62);
    return top;
  }

  private *wings(): Generator<void> {
    const { w } = this;
    const screened = (j: number): readonly [number, number] | undefined => [undefined, [0.02, 0.32] as const, [0.6, 0.97] as const][(((j * 2 + 9) % 3) + 3) % 3];
    const pair = (a: number, b: number, c: number, d: number) => (j: number): Bay[] => [
      { u0: a, u1: b, kind: "loggia", screen: screened(j) },
      { u0: c, u1: d, kind: "loggia", screen: screened(j + 1) },
    ];

    // To the visitor's right: five floors in the colour of sand. Our terrace neighbours live on its roof.
    const sand = stucco(SAND);
    let y = this.wing(LEFT, sand, pair(-15.05, -10.45, -10.05, -5.45), { left: true }, { right: WALL_Z }, GROUND, [-12, 2.3, -3.2, 26]);
    const edge = new Side(w, 0, LEFT.z1, 0, 1);
    for (let j = GROUND + 1; j <= LEFT.to; j++) edge.box(LEFT.x0 + 0.4, LEFT.x1 - 0.4, floorAt(j) - SLAB + 0.03, floorAt(j) + 0.03, -0.02, 0.12, stucco(BONE), true);
    const lamp: Lamp = [-12, y + 2.3, -3.2, 26];
    this.trough(edge, LEFT.x0 + 0.3, LEFT.x1 - 0.23, y, -0.81, -0.27, 0.46, stucco(BONE, lamp), 0, true, 0.35);
    this.pergola(-14.8, -9.6, -6, -1.4, y, 2.4, lamp);
    this.lounger(-13.2, y, -3.6, 1.9, lamp, true);
    this.lounger(-11.1, y, -3.6, 0.85, lamp);
    w.box(-12.9, -11.7, y, y + 0.32, -2.75, -2.15, stone(lamp), { ...ALL, under: false });
    w.quad([-12.6, y + 0.33, -2.3, -12, y + 0.33, -2.3, -12, y + 0.33, -2.6, -12.6, y + 0.33, -2.6], [0, 1, 0], { part: PART.lamp, color: new Color(1, 0.42, 0.12), use: 1 });
    const far: Lamp = [-7, y + 2.2, -1.5, 14];
    w.box(-8.4, -6.6, y + 0.7, y + 0.745, -2.65, -1.8, plain(CEDAR, far));
    for (const x of [-8.2, -6.88]) w.box(x, x + 0.08, y, y + 0.7, -2.5, -1.95, plain(BRONZE, far), { ...ALL, top: false, under: false });
    for (const x of [-8, -7.5, -7]) {
      this.chair(x, y, -1.58, 1, far);
      this.chair(x, y, -2.87, -1, far);
    }
    this.pot(-9.1, y, -0.9, 0.3, lamp, 1.5);
    this.pot(-5.7, y, -0.7, 0.26, far);
    this.pot(-5.6, y, -8.4, 0.3, far, 1.3);
    yield;

    // Three floors beyond it, white, with one wide loggia on the last.
    y = this.wing(LOW_LEFT, stucco(BONE), (j) => (j === LOW_LEFT.to ? [{ u0: -22.4, u1: -16.2, kind: "loggia", screen: [0.3, 0.55] }] : [{ u0: -22.2, u1: -19.6, kind: "window", hood: 0.42 }, { u0: -18.6, u1: -16.4, kind: j === GROUND ? "door" : "window", hood: 0.42 }]), { left: true });
    this.trough(new Side(w, 0, LOW_LEFT.z1, 0, 1), -22.6, -15.9, y, -0.77, -0.27, 0.4, stucco(BONE), 0, false, 0.4);
    this.slimRoof(-22.3, -17.2, y + 2.5, -8.5, -3.4, 0.2, 0.4, 0.12);
    for (const x of [-22.3, -17.3]) for (const z of [-8.5, -3.5]) w.box(x, x + 0.1, y, y + 2.5, z, z + 0.1, plain(BRONZE));
    yield;

    // To the left: four floors the colour of clay, more wall than glass.
    y = this.wing(RIGHT, stucco(CLAY), (j) => {
      const swap = (j - GROUND) % 2 === 1;
      const loggia: Bay = { u0: 9.5, u1: 13.4, kind: "loggia", screen: swap ? [0.55, 0.96] : undefined };
      return [loggia, { u0: swap ? 14.5 : 15.7, u1: swap ? 16.9 : 18.4, kind: "window", hood: 0.5 }, ...(swap ? [{ u0: 17.7, u1: 18.5, kind: "slot" } as Bay] : [{ u0: 14.3, u1: 14.95, kind: "slot" } as Bay])];
    }, { right: true }, { left: WALL_Z }, GROUND, [14, 2.4, -2.6, 20]);
    const mild: Lamp = [14, y + 2.4, -2.6, 20];
    const right = new Side(w, 0, RIGHT.z1, 0, 1);
    this.trough(right, 9.23, 19, y, -0.81, -0.27, 0.46, stucco(CLAY, mild), 0, true, 0.35);
    w.box(13.95, 14.05, y, y + 2.6, -2.65, -2.55, plain(BRONZE, mild));
    this.slimRoof(12.6, 15.4, y + 2.55, -4, -1.2, 0, 0, 0.07);
    this.hanging(13.3, y + 2.55, -2.6);
    this.hanging(14.7, y + 2.55, -2.6);
    this.lounger(13.2, y, -2.6, 0.8, mild, true);
    this.lounger(14.9, y, -2.6, 0.8, mild);
    this.pot(18.3, y, -1.6, 0.32, mild, 1.6);
    this.pot(9.9, y, -1.2, 0.28, mild);
    yield;

    // Two floors of stone with the way to the cars.
    const block = stone(graze(20, STREET_Y + 0.05, 1.9, 2));
    y = this.wing(LOW_RIGHT, block, () => [{ u0: 20.1, u1: 26.3, kind: "loggia", edge: "rail", screen: [0.05, 0.36] }], { right: true }, { left: RIGHT.z1 }, GROUND + 1);
    const garage = new Side(w, 0, LOW_RIGHT.z1, 0, 1);
    const doors: [number, number, number, number][] = [
      [20.1, 22.9, STREET_Y, STREET_Y + 2.3],
      [23.5, 26.3, STREET_Y, STREET_Y + 2.3],
    ];
    garage.wall(LOW_RIGHT.x0, LOW_RIGHT.x1, STREET_Y, floorAt(GROUND + 1) - SLAB, doors, block, 1.6);
    for (const [a, b, low, high] of doors) {
      garage.reveal(a, b, low, high, 0.25, block);
      garage.face(a, b, low, high, -0.25, slats(CEDAR, 1));
    }
    this.trough(garage, 19.8, 26.7, y, -0.77, -0.27, 0.4, stucco(BONE), 0.5, false, 0.5);
    for (let x = 20.4; x < 26; x += 1.75) w.quad([x, y + 0.35, -5, x + 1.6, y + 0.35, -5, x + 1.6, y + 1, -6.8, x, y + 1, -6.8], [0, 0.94, 0.34], plain(new Color(0.018, 0.019, 0.024)));
  }

  /** A house beside or behind ours, plainer. */
  private neighbour(x0: number, x1: number, z0: number, z1: number, floors: number, color: Color): void {
    const { w } = this;
    const wall = stucco(color);
    const to = GROUND + floors - 1;
    const loggia = this.rnd() < 0.5;
    const middle = (x0 + x1) / 2;
    this.wing({ x0, x1, z0, z1, to }, wall, (j) => {
      const swap = (j + 20) % 2 === 0;
      const big: Bay = loggia ? { u0: x0 + 0.5, u1: middle - 0.4, kind: "loggia", screen: swap ? [0.5, 0.95] : undefined } : { u0: middle + 0.4, u1: x1 - 0.5, kind: "loggia", screen: swap ? [0.05, 0.4] : undefined };
      const small: Bay = loggia ? { u0: middle + 0.8, u1: x1 - 1, kind: "window", hood: 0.4 } : { u0: x0 + 1, u1: middle - 0.8, kind: "window", hood: 0.4 };
      return loggia ? [big, small] : [small, big];
    }, { left: true, right: true });
    const top = floorAt(to + 1);
    const room = attic(x0, x1, z0, z1);
    w.box(room.x0, room.x1, top, top + 2.45, room.z0, room.z1, stucco(BONE), { ...ALL, under: false });
    this.glazing(new Side(w, 0, room.z1, 0, 1), room.x0 + 0.5, room.x1 - 0.5, top + 0.05, top + 2.2, 0.01, top, this.someone(), false, 4);
    this.slimRoof(room.x0, room.x1, top + 2.45, room.z0, room.z1, 0.5, 1.2, 0.13);
    for (const [s, deep] of [
      [new Side(w, x1, z1, 1, 0), z1 - z0],
      [new Side(w, x0, z0, -1, 0), z1 - z0],
    ] as const)
      for (let j = GROUND; j <= to; j++)
        for (const u of [2.4, deep - 4.4]) {
          this.glazing(s, u, u + 2, floorAt(j) + 0.9, floorAt(j) + 2.3, 0.015, floorAt(j), this.someone(), false, 2);
          s.box(u - 0.05, u + 2.05, floorAt(j) + 2.3, floorAt(j) + 2.35, 0, 0.35, plain(BRONZE));
        }
  }

  /** The garden before the house: walls of stone, a gate, a way of large slabs, water, and plants with lamps at their feet. */
  private *garden(): Generator<void> {
    const { w, plants } = this;
    const y = STREET_Y;
    const [z0, z1] = [WALL_Z, 5.42];
    const patch = (x0: number, x1: number, a: number, b: number, look: Look, up: number): void => w.quad([x0, y + up, b, x1, y + up, b, x1, y + up, a, x0, y + up, a], [0, 1, 0], look);
    const way: Lamp = [3.3, y + 2.9, 3.4, 22];
    patch(PLOT.x0, 19, -1.4, z1, { part: PART.paving, color: GRAVEL, use: 1 }, 0.05);
    patch(27.3, PLOT.x1, -2.4, z1, { part: PART.paving, color: GRAVEL, use: 1 }, 0.05);
    patch(19.4, 27, 1.9, z1, paving(PAVER), 0.06);
    patch(0.5, 6.1, z0, z1, paving(PAVER, way, 0.4), 0.064);

    // Walls along the pavement, open where people and cars go through.
    const block = stone(graze(-23.4, y + 0.02, 2.1, 0.9));
    for (const [a, b, high] of [
      [PLOT.x0 + 0.4, -17.4, 0.95],
      [-16.6, -8.6, 1.25],
      [-7.6, -0.6, 0.95],
      [7.2, 12.4, 1.25],
      [13.2, 18.9, 0.95],
      [27.6, PLOT.x1 - 0.4, 0.95],
    ]) {
      w.box(a, b, y, y + high, z1 - 0.34, z1, block, { ...ALL, under: false });
      w.box(a - 0.03, b + 0.03, y + high, y + high + 0.05, z1 - 0.38, z1 + 0.04, plain(BRONZE));
    }
    for (const x of [-0.6, 6.7]) w.box(x, x + 0.5, y, y + 2.1, z1 - 0.5, z1, stone(graze(x + 0.25, y + 0.05, 1000, 1.4)), { ...ALL, under: false });

    // Still water beside the way in.
    patch(7.4, 12.6, 2.9, 4.5, { part: PART.water, color: new Color(0.03, 0.06, 0.06) }, 0.32);
    for (const [a, b, c, d] of [
      [7.2, 12.8, 4.5, 4.7],
      [7.2, 12.8, 2.7, 2.9],
      [7.2, 7.4, 2.9, 4.5],
      [12.6, 12.8, 2.9, 4.5],
    ])
      w.box(a, b, y, y + 0.4, c, d, stone([10, y + 0.6, 3.6, 5]), { ...ALL, under: false });

    const spots: [x: number, z: number, kind: "palm" | "tree" | "agave" | "spoon" | "barrel", size: number][] = [
      [-19.8, 2.2, "palm", 8.6],
      [-17.6, 3.3, "palm", 7.2],
      [-9.2, 3.4, "palm", 9.2],
      [15.6, 3.2, "palm", 8.4],
      [17.6, 2.4, "palm", 6.6],
      [29.2, 2.6, "palm", 9.4],
      [-25.6, 1.2, "palm", 10.5],
      [-13.4, 3, "tree", 4.6],
      [-4, 3.35, "tree", 4],
      [10.2, 2, "tree", 4.4],
      [33, 2.8, "tree", 4.8],
      [-29, 3, "tree", 4.6],
      [-1.4, 4.4, "agave", 0.62],
      [-2.9, 4.5, "barrel", 0.3],
      [-3.5, 4.2, "barrel", 0.22],
      [-6.3, 4.4, "agave", 0.55],
      [-6.9, 3.4, "spoon", 0.6],
      [-10.6, 4.3, "spoon", 0.62],
      [-11.6, 4.5, "agave", 0.5],
      [-15.3, 4.3, "agave", 0.66],
      [-16, 3.2, "barrel", 0.3],
      [-18.9, 4.3, "barrel", 0.28],
      [-21.4, 4, "agave", 0.6],
      [-23.8, 4.2, "spoon", 0.6],
      [6.8, 3.6, "agave", 0.5],
      [13.5, 4.1, "agave", 0.6],
      [14.4, 4.5, "barrel", 0.28],
      [14.9, 4.1, "barrel", 0.2],
      [16.8, 4.3, "spoon", 0.6],
      [18.2, 4.2, "agave", 0.55],
      [28.4, 4.2, "agave", 0.6],
      [30.6, 4.4, "barrel", 0.3],
      [31.4, 3.9, "spoon", 0.62],
      [34.6, 4.3, "agave", 0.6],
      [-27.2, 4.2, "agave", 0.6],
      [-31, 4.4, "spoon", 0.6],
    ];
    for (const [x, z, kind, size] of spots) {
      const foot: Lamp = [x + 0.3, y + 0.15, z + 0.65, 9];
      const up = y + 0.05;
      if (kind === "palm") plants.palm(x, up, z, size * Math.min(1, FLOORS_DOWN / 6), [x + 0.35, y + 0.1, z + 0.8, 60]);
      else if (kind === "tree") plants.tree(x, up, z, size, [x + 0.4, y + 0.1, z + 0.7, 38]);
      else if (kind === "barrel") plants.barrel(x, up, z, size, foot);
      else plants.agave(x, up, z, size, foot, kind === "spoon");
      if (kind === "palm" || kind === "tree") yield;
    }
    for (let k = 0; k < 26; k++) {
      const x = PLOT.x0 + 1.5 + this.rnd() * (PLOT.x1 - PLOT.x0 - 3);
      const z = 2.9 + this.rnd() * 1.5;
      if (x > -0.8 && x < 13.2) continue;
      if (x > 18.6 && x < 27.6) continue;
      plants.bush(x, y + 0.04, z, 0.28 + this.rnd() * 0.16, 0.45 + this.rnd() * 0.3, NO_LAMP, this.rnd() < 0.25 ? 0.8 : 0, false);
    }
    // Lamps as high as a knee along the way in.
    for (const x of [0.2, 6.35]) for (const z of [4.6, 3]) w.box(x - 0.04, x + 0.04, y, y + 0.5, z - 0.04, z + 0.04, plain(BRONZE, way));
  }

  /** The yard between the houses, which shows past the lower roofs: a pool with its deck, and trees on gravel. */
  private *yard(): Generator<void> {
    const { w, plants } = this;
    const y = STREET_Y;
    const z0 = PLOT.z0 + 0.1;
    const patch = (x0: number, x1: number, a: number, b: number, look: Look, up: number): void => w.quad([x0, y + up, b, x1, y + up, b, x1, y + up, a, x0, y + up, a], [0, 1, 0], look);
    const gravel: Look = { part: PART.paving, color: new Color("#9c8a76"), use: 1 };
    patch(PLOT.x0, 27.3, z0, -1.4, gravel, 0.05);
    patch(27.3, PLOT.x1, z0, -2.4, gravel, 0.05);

    const pool = { x0: -6.4, x1: 4.6, z0: -43.6, z1: -39.2 };
    const deck = { x0: -9.4, x1: 7.6, z0: -49.6, z1: -36.8 };
    const lamp: Lamp = [-4.4, y + 2.45, -47.4, 26];
    const slabs = paving(PAVER, lamp);
    patch(deck.x0, deck.x1, pool.z1, deck.z1, slabs, 0.08);
    patch(deck.x0, deck.x1, deck.z0, pool.z0, slabs, 0.08);
    patch(deck.x0, pool.x0, pool.z0, pool.z1, slabs, 0.08);
    patch(pool.x1, deck.x1, pool.z0, pool.z1, slabs, 0.08);
    patch(pool.x0, pool.x1, pool.z0, pool.z1, { part: PART.water, color: new Color(0.02, 0.4, 0.5), use: 1 }, 0.065);
    for (const [a, b, c, d] of [
      [-1.4, 0.6, deck.z1, -16],
      [-14.9, deck.x0, -41.4, -40],
      [deck.x1, 12.9, -41.4, -40],
    ])
      patch(a, b, Math.min(c, d), Math.max(c, d), slabs, 0.08);
    yield;

    this.pergola(-6.6, -2.2, -48.8, -46, y + 0.08, 2.4, lamp);
    this.lounger(-5.5, y + 0.08, -47.2, 0.8, lamp, true);
    this.lounger(-3.4, y + 0.08, -47.2, 0.8, lamp);
    for (const x of [0.2, 2, 3.8]) this.lounger(x, y + 0.08, -46.2, 0.8, NO_LAMP, x === 2);
    for (const x of [-8.6, 6.8]) for (const z of [-37.6, -48.8]) this.pot(x, y + 0.08, z, 0.34, NO_LAMP, 1.5);

    const block = stone(NO_LAMP);
    for (const [a, b] of [
      [PLOT.x0 + 0.4, -10.4],
      [-7.6, 9.4],
      [12.2, PLOT.x1 - 0.4],
    ]) {
      w.box(a, b, y, y + 1.25, z0 + 0.2, z0 + 0.54, block, { ...ALL, under: false });
      w.box(a - 0.03, b + 0.03, y + 1.25, y + 1.3, z0 + 0.16, z0 + 0.58, plain(BRONZE));
    }
    yield;

    for (const [x, z, high] of [
      [-10.8, -36.2, 8.8],
      [9.4, -47.4, 9.6],
    ]) {
      plants.palm(x, y + 0.05, z, high, [x + 0.35, y + 0.1, z + 0.8, 60]);
      yield;
    }
    for (const [x, z, high] of [
      [-19.6, -23.6, 4.8],
      [21.4, -24.4, 4.8],
    ]) {
      plants.tree(x, y + 0.05, z, high, [x + 0.4, y + 0.1, z + 0.7, 38]);
      yield;
    }
  }

  /** What the balcony part draws, for its shadow on the house. */
  private balconyShade(): void {
    const { w } = this;
    const { x0, x1, edge, y0, y1 } = ROOF_SLAB;
    w.shade(x0, x1, y0, y1, WALL_Z - 0.4, edge);
    w.shade(x0, x1, SLAB_Y, -0.02, WALL_Z - 0.4, edge);
    for (const [a, b] of OURS) w.shade(a, b, SLAB_Y, ROOF_Y, WALL_Z - 1.6, WALL_Z + PIER);
    w.shade(OURS[0][0], OURS[1][1], SLAB_Y, ROOF_Y, WALL_Z - 1.6, WALL_Z);
    w.shade(RAIL.x0 - 0.03, RAIL.x1 + 0.03, RAIL.y - 0.018, RAIL.y, RAIL.z - 0.03, RAIL.z + 0.03);
    for (const x of [RAIL.x0, RAIL.x1]) w.shade(x - 0.03, x + 0.03, RAIL.y - 0.018, RAIL.y, WALL_Z, RAIL.z);
    for (let x = RAIL.x0; x < RAIL.x1 + 0.1; x += RAIL.post) w.shade(x - 0.022, x + 0.022, 0, RAIL.y, RAIL.z - 0.01, RAIL.z + 0.01);
    const r = TABLE.radius * 0.86;
    w.shade(TABLE.x - r, TABLE.x + r, TABLE.y - 0.02, TABLE.y, TABLE.z - r, TABLE.z + r);
  }

  /** Builds the house in small steps, and pauses after each. */
  *steps(): Generator<void> {
    yield* this.tower();
    this.base();
    yield;
    yield* this.wings();
    for (const [x0, x1, z0, z1, floors, color] of NEIGHBOURS) {
      this.neighbour(x0, x1, z0, z1, floors, color);
      yield;
    }
    yield* this.garden();
    yield* this.yard();
    this.balconyShade();
  }

  get solids(): readonly Solid[] {
    return this.w.solids;
  }

  geometry(): BufferGeometry {
    return this.w.geometry();
  }

  /** What stops the drone, without a look. */
  hardFaces(): BufferGeometry {
    return this.w.hardFaces();
  }

  /** The whole house at once. */
  build(): { geometry: BufferGeometry; solids: readonly Solid[]; triangles: number } {
    for (const _ of this.steps());
    return { geometry: this.w.geometry(), solids: this.w.solids, triangles: this.w.triangles };
  }
}
