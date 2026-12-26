import { BLOOMS, GREENS } from "./court-garden.ts";
import { ARCS, BRONZE, CHEQUER, CourtParts, DOOR, GLAZE, IRON, LIME, MOUTHS, OCHRE, PATIO, PAVING, ROSE, SAGE, SAND, STONE, TEAL, TILES, WOOD, type Lamp } from "./court-parts.ts";
import { CYPRESSES, OLIVE, ORANGES } from "./court-trees.ts";
import { Color, CourtWriter, Face, PART, spread, unit, type Drawn, type Hole, type P2, type P3, type Paint } from "./court-writer.ts";
import { STREET_Y } from "./layout.ts";
import { random } from "./random.ts";
import { SITES } from "./sites.ts";

/**
 * The Spanish court as a building of its own in the quarter: wings of two to four floors around a patio that opens
 * toward our balcony, with an arched tower, terraces, a tiled fountain and a gate with a bell. Metres over the street;
 * -Z looks at the balcony and +X at the road.
 */

/** What shades the street and the ground around it: boxes for the height map of the quarter. */
export type Mass = { x: P2; z: P2; high: number };

const { x0: X0, x1: X1, z0: Z0, z1: Z1, high: HIGH } = SITES.court;
/** Heights of the floors, and of the ground of the court. */
const F = [0.12, 3.35, 6.45, 9.55] as const;
const GROUND = F[0];
/** The wings: beside the road, at the back, and at the visitor's right with its higher part behind. */
const ROAD = { x: [-31.2, -22.8], z: [61, 82.6], eave: 6.3 } as const;
const BACK = { x: [-58, -31.2], z: [73.6, 82.6], eave: 9.45 } as const;
const STEP = { x: [-67.5, -58], z: [61.5, 71.5], top: F[2] } as const;
const HIGHEST = { x: [-67.5, -58], z: [71.5, 82.6], eave: 12.5 } as const;
const GARDEN_HOUSE = { x: [-76, -67.5], z: [66.5, 79.5], eave: 6.2 } as const;
const KITCHEN = { x: [-75, -69.5], z: [60.5, 66.5], eave: 3.25 } as const;
const PORCH = { x: [-30.4, -23.6], z: [56.6, 61], top: 3.3 } as const;
const TOWER = { x: [-36.2, -31.2], z: [70.4, 75.4], sill: 10.1, wall: 12.6 } as const;
/** The arcade before the back wing: its front, its ends, and how many arches it has. */
const ARCADE = { z: 70.8, x: [-56.6, -36.2], bays: 7, thick: 0.4, spring: 1.8 } as const;
/** The way through the road's wing, and the line of the fountain and the gate. */
const PASSAGE = { z: 64.9, half: 1.35 } as const;
export const AXIS = { x: -46.4, z: 64.9 } as const;
const STAIR = { x: [-58, -56.6], z: [64.6, 70.3], steps: 19 } as const;
const WALL = { z: 57.2, high: 2.45, thick: 0.34 } as const;

/** The open ground between the wings. */
export const PATIO_AREA = { x0: STEP.x[1], x1: ROAD.x[0], z0: WALL.z, z1: BACK.z[0] } as const;

export const MASSES: readonly Mass[] = [
  { x: ROAD.x, z: ROAD.z, high: 7.3 },
  { x: BACK.x, z: BACK.z, high: 10.4 },
  { x: STEP.x, z: STEP.z, high: STEP.top + 0.8 },
  { x: HIGHEST.x, z: HIGHEST.z, high: 13.4 },
  { x: GARDEN_HOUSE.x, z: GARDEN_HOUSE.z, high: 7 },
  { x: KITCHEN.x, z: KITCHEN.z, high: 3.6 },
  { x: PORCH.x, z: PORCH.z, high: PORCH.top + 0.8 },
  { x: TOWER.x, z: TOWER.z, high: 13.6 },
  { x: [-57, ROAD.x[0]], z: [ARCADE.z, BACK.z[0]], high: 6.2 },
];

/** Rooms behind the walls: nobody sees into them but through the glass, and nothing gets there. `roof` marks those with a roof over them. */
export const INDOORS: readonly { x: P2; z: P2; y: P2; roof: boolean }[] = [
  { x: ROAD.x, z: [ROAD.z[0], PASSAGE.z - PASSAGE.half], y: [GROUND, F[1]], roof: false },
  { x: ROAD.x, z: [PASSAGE.z + PASSAGE.half, ROAD.z[1]], y: [GROUND, F[1]], roof: false },
  { x: ROAD.x, z: ROAD.z, y: [F[1], ROAD.eave], roof: true },
  { x: BACK.x, z: BACK.z, y: [GROUND, BACK.eave], roof: true },
  { x: STEP.x, z: STEP.z, y: [GROUND, STEP.top], roof: false },
  { x: HIGHEST.x, z: HIGHEST.z, y: [GROUND, HIGHEST.eave], roof: true },
  { x: GARDEN_HOUSE.x, z: GARDEN_HOUSE.z, y: [GROUND, GARDEN_HOUSE.eave], roof: true },
  { x: KITCHEN.x, z: KITCHEN.z, y: [GROUND, KITCHEN.eave], roof: true },
  { x: PORCH.x, z: PORCH.z, y: [GROUND, PORCH.top], roof: false },
  { x: TOWER.x, z: TOWER.z, y: [GROUND, TOWER.sill], roof: false },
];

/** What an opening is: its size, its frame and what hangs before it. */
type Kind = "small" | "shut" | "box" | "grille" | "arch" | "door" | "french" | "balcony" | "gate";
type Spot = readonly [u: number, kind: Kind];
type Rows = { shade?: Paint; lit?: number; frame?: Paint; deep?: number; plain?: boolean };

const grown = (p: P2, k: number): P2 => [p[0] - k, p[1] + k];
const spotHole = (u: number, floor: number, half: number, from: number, to: number, rise = 0): Hole => ({ u0: u - half, u1: u + half, y0: floor + from, y1: floor + to, rise, steps: 7 });

export type BuiltCourt = { drawn: Drawn; solid: Float32Array<ArrayBuffer>; lamps: Lamp[] };

export class CourtPlan {
  readonly w = new CourtWriter(STREET_Y);
  readonly rnd = random(4417);
  readonly p = new CourtParts(this.w, this.rnd);

  /** The lamps, with their heights as the world counts them. */
  get lamps(): Lamp[] {
    return this.p.lamps.map(({ at, power, reach }) => ({ at: [at[0], at[1] + STREET_Y, at[2]], power, reach }));
  }

  /** The parts of the building, each small enough to be drawn between two frames of the page. */
  readonly pieces: readonly (() => void)[] = [
    () => this.ground(),
    () => this.roadWing(),
    () => this.roadRoof(),
    () => this.porch(),
    () => this.backWing(),
    () => this.backRoof(),
    () => this.arcade(),
    () => this.gallery(),
    () => this.tower(),
    () => this.towerRoom(),
    () => this.step(),
    () => this.stepTerrace(),
    () => this.highest(),
    () => this.gardenHouse(),
    () => this.stair(),
    () => this.fountain(),
    () => this.patio(),
    () => this.gate(),
    () => this.walls(),
    () => this.garden(),
  ];

  build(): this {
    for (const piece of this.pieces) piece();
    return this;
  }

  /** The finished building in plain numbers. */
  built(): BuiltCourt {
    return { drawn: this.w.drawn, solid: this.w.solids, lamps: this.lamps };
  }

  private back(z: number): Face {
    return new Face(this.w, "back", z);
  }
  private front(z: number): Face {
    return new Face(this.w, "front", z);
  }
  /** Looks to the road. */
  private left(x: number): Face {
    return new Face(this.w, "left", x);
  }
  private right(x: number): Face {
    return new Face(this.w, "right", x);
  }

  // ------------------------------------------------------------------ walls with their windows

  /** One floor of a wall with its openings. `floor` is where the rooms begin, `y` where the wall does. */
  private storey(face: Face, u0: number, u1: number, y: number, top: number, floor: number, spots: readonly Spot[], wall: Paint, { shade = SAGE, lit = 0.45, frame = WOOD, deep = 0.24, plain = false }: Rows = {}): void {
    const { p, w } = this;
    const made = spots.map(([u, kind]): [Hole, Kind] => {
      if (kind === "small") return [spotHole(u, floor, 0.3, 1.2, 1.8, 0.3), kind];
      if (kind === "arch") return [spotHole(u, floor, 0.55, 0.78, 1.65, 0.55), kind];
      if (kind === "gate") return [spotHole(u, floor, 0.95, 0, 1.75, 0.95), kind];
      if (kind === "door" || kind === "french" || kind === "balcony") return [spotHole(u, floor, 0.6, 0, kind === "door" ? 1.8 : 2.25, kind === "door" ? 0.6 : 0), kind];
      return [spotHole(u, floor, 0.52, 0.85, 2.15), kind];
    });
    w.flat([face.at(u0, y), face.at(u1, y), face.at(u1, top), face.at(u0, top)], () => {
      face.wall(u0, u1, y, top, made.map(([hole]) => hole), wall);
      for (const [hole, kind] of made) this.opening(face, hole, kind, floor, wall, { shade, lit, frame, deep, plain });
    });
    for (const [hole, kind] of made) {
      if (kind !== "balcony") continue;
      // Over the way through the wing its brackets stand clear of the arch.
      const over = Math.abs(Math.abs(hole.u0 + hole.u1) / 2 - PASSAGE.z) < 0.01 && floor === F[1];
      p.balcony(face, hole.u0 - (over ? 1.35 : 0.72), hole.u1 + (over ? 1.35 : 0.72), floor, face.at(0, 0, 1)[2] > Z1 ? 0.7 : 0.8, wall, over ? 0.16 : 0.3);
    }
  }

  private opening(face: Face, hole: Hole, kind: Kind, floor: number, wall: Paint, { shade, lit, frame, deep, plain }: Required<Rows>): void {
    const { p, w } = this;
    const door = hole.y0 === floor;
    if (kind === "gate" || kind === "door") {
      this.plankDoor(face, hole, wall, kind === "gate" ? DOOR : frame === WOOD ? DOOR : frame);
      face.band(hole, 0.15, 0, 0.018, TILES, true);
      return;
    }
    p.window(face, hole, floor, wall, { deep, door, lit, frame, plain, bars: door ? 4 : kind === "small" ? 2 : 3 });
    if (kind === "shut" || kind === "balcony") p.shutters(face, hole, shade);
    if (kind === "arch") face.band(hole, 0.1, 0, 0.03, STONE, true);
    if (kind === "small") face.band(hole, 0.12, 0, 0.018, ARCS, false, 0.12);
    if (kind === "grille") {
      p.grille(face, hole);
      face.band(hole, 0.09, 0, 0.028, STONE, true);
    }
    if (kind === "box") {
      face.tiles(hole.u0 - 0.02, hole.u1 + 0.02, hole.y1 + 0.05, hole.y1 + 0.2, 0.014, TILES);
      p.garden.trough(face, hole.u0, hole.u1, hole.y0 - 0.25, 0.04);
      w.soft(() => {
        for (const u of [hole.u0 + 0.15, hole.u1 - 0.15]) face.box(u - 0.012, u + 0.012, hole.y0 - 0.27, hole.y0 - 0.25, 0, 0.25, IRON);
      });
    }
  }

  /** A closed door of upright boards with iron straps and nails, in an arched hole. */
  private plankDoor(face: Face, hole: Hole, wall: Paint, paint: Paint): void {
    const { w } = this;
    const deep = 0.26;
    face.reveal(hole, deep, wall);
    face.fill(hole, -deep, { ...paint, seed: this.rnd() }, (u, y) => [y - hole.y0, u - hole.u0]);
    w.soft(() => {
      const m = (hole.u0 + hole.u1) / 2;
      const top = hole.y1 + hole.rise * 0.6;
      for (const u of spread(hole.u0, hole.u1, 0.16).slice(1, -1)) w.wire(face.at(u, hole.y0, -deep), face.at(u, hole.y1 + hole.rise * Math.sqrt(Math.max(0, 1 - ((u - m) / (hole.u1 - m)) ** 2)), -deep), 0.006, GAP);
      for (const y of [hole.y0 + 0.35, hole.y0 + 1.1, hole.y1 - 0.05]) for (const [a, b] of [[hole.u0 + 0.04, m - 0.1], [m + 0.1, hole.u1 - 0.04]]) face.box(a, b, y, y + 0.05, -deep, -deep + 0.014, IRON);
      face.box(m - 0.012, m + 0.012, hole.y0, top, -deep, -deep + 0.02, paint, "btu");
      w.lathe(...this.flat(face.at(m + 0.09, 0, -deep + 0.05)), [[0.01, hole.y0 + 1.0], [0.032, hole.y0 + 1.03], [0.01, hole.y0 + 1.06]], 6, BRONZE);
    });
  }

  private flat([x, , z]: P3): [number, number] {
    return [x, z];
  }

  /** A soft edge under the eaves, or between two floors. */
  private moulding(face: Face, u0: number, u1: number, y: number, paint: Paint, k = 1): void {
    this.w.soft(() => face.prism([[0, y], [0.04 * k, y], [0.08 * k, y + 0.06 * k], [0.08 * k, y + 0.11 * k], [0.02, y + 0.16 * k], [0, y + 0.16 * k]], u0, u1, paint));
  }

  // ------------------------------------------------------------------ the wing beside the road

  private roadWing(): void {
    const { p } = this;
    const [[x0, x1], [z0, z1]] = [ROAD.x, ROAD.z];
    const top = ROAD.eave - 0.06;
    const way = (u: number): Hole => ({ u0: u - PASSAGE.half, u1: u + PASSAGE.half, y0: GROUND, y1: 1.5, rise: 1.15, steps: 14 });

    const road = this.left(x1);
    const gate = way(-PASSAGE.z);
    const split = -PASSAGE.z - 2.1;
    this.storey(road, -z1, split, 0, F[1], GROUND, [[-81.1, "grille"], [-78.4, "grille"], [-75.4, "door"], [-72.4, "grille"], [-69.4, "grille"]], LIME, { lit: 0.6 });
    road.wall(split, -z0, 0, F[1], [gate], LIME);
    road.reveal(gate, x1 - x0, SAND, 0, false);
    road.band(gate, 0.24, 0, 0.022, TILES, true, 0.12);
    road.band({ ...gate, u0: gate.u0 - 0.24, u1: gate.u1 + 0.24, rise: 1.39 }, 0.07, 0, 0.05, STONE, true);
    this.storey(road, -z1, -z0, F[1], top, F[1], [[-81, "shut"], [-77.9, "box"], [-74.6, "balcony"], [-71.2, "shut"], [-68, "box"], [-64.9, "balcony"], [-62.2, "small"]], LIME, { shade: TEAL });
    this.moulding(road, -z1, -z0, F[1] - 0.2, LIME);
    for (const u of [-76.9, -73.9]) p.lantern(road, u, 2.5, 9, 3.6, 1.2);
    for (const u of [-67.1, -62.7]) p.lantern(road, u, 2.55, 10, 4, 1.35);

    const court = this.right(x0);
    const inner = way(PASSAGE.z);
    this.storey(court, z0, PASSAGE.z - 1.8, 0, F[1], GROUND, [[62, "small"]], LIME);
    court.wall(PASSAGE.z - 1.8, PASSAGE.z + 1.8, 0, F[1], [inner], LIME);
    this.storey(court, PASSAGE.z + 1.8, TOWER.z[0], 0, F[1], GROUND, [[68.6, "grille"]], LIME, { lit: 1 });
    court.band(inner, 0.15, 0, 0.02, ARCS, true);
    this.storey(court, z0, TOWER.z[0], F[1], top, F[1], [[62.3, "box"], [64.9, "balcony"], [68.3, "shut"]], LIME, { shade: TEAL, lit: 0.7 });
    this.moulding(court, z0, TOWER.z[0], F[1] - 0.2, LIME);
    p.lantern(court, 67.1, 2.5, 9, 3.8, 1.2);
    p.garden.climber(court, [[70.0, 0.1], [69.7, 2], [70, 3.6], [69.5, 5], [67, 5.9]], 0.75);

    const end = this.back(z0);
    end.rect(-x1, -x0, 0, F[1], 0, LIME);
    this.storey(end, -x1, -x0, F[1], top, F[1], [[24.4, "shut"], [27, "french"], [29.7, "shut"]], LIME, { shade: TEAL, lit: 0.8 });
    const street = this.front(z1);
    this.storey(street, x0, x1, 0, F[1], GROUND, [[-29.6, "grille"], [-27, "door"], [-24.4, "grille"]], LIME, { plain: true });
    this.storey(street, x0, x1, F[1], top, F[1], [[-29.6, "shut"], [-27, "balcony"], [-24.4, "shut"]], LIME, { shade: TEAL, plain: true });
    this.moulding(street, x0, x1, F[1] - 0.2, LIME);

    // The lamp in the passage, and stones for wheels at its corners.
    p.body([-27, 2.62, PASSAGE.z], 1.7, 0.2);
    p.lamp([-27, 2.3, PASSAGE.z], 26, 5.4);
  }

  private roadRoof(): void {
    this.p.hipRoof(ROAD.x, ROAD.z, ROAD.eave, 0.36, 0.55, "b");
    this.p.chimney(-25.6, 71.6, 6.9, 8.75);
  }

  /** The low rooms before that wing, with a terrace on top. */
  private porch(): void {
    const { p, w } = this;
    const [[x0, x1], [z0, z1]] = [PORCH.x, PORCH.z];
    const { top } = PORCH;
    this.storey(this.back(z0), -x1, -x0, 0, top, GROUND, [[24.9, "arch"], [27, "arch"], [29.1, "arch"]], LIME, { lit: 1 });
    this.storey(this.left(x1), -z1, -z0, 0, top, GROUND, [[-58.8, "grille"]], LIME, { lit: 1 });
    this.storey(this.right(x0), z0, z1, 0, top, GROUND, [[58.9, "arch"]], LIME, { lit: 1 });
    w.floor([x0, x1], [z0, z1], top, PAVING);
    this.parapet(this.back(z0), -x1, -x0, top, 0.86);
    this.parapet(this.left(x1), -z1, -z0 - 0.22, top, 0.86);
    this.parapet(this.right(x0), z0 + 0.22, z1, top, 0.86);
    this.pergola([x0 + 0.5, x1 - 0.5], [z0 + 0.7, z1 - 0.35], top, 2.35, 1.7);
    p.garden.overhang(this.back(z0), 25, top + 0.9, 1.2, 1.1, 46);
    p.garden.pot([-29.9, top, 60.4], 0.26, 0.42, "agave");
    p.garden.pot([-24.02, top, 60.78], 0.26, 0.45, "tree");
    this.table(-28.4, 58.9, top);
    this.bench([-26.6, -24.9], [58.5, 59.1], top);
  }

  // ------------------------------------------------------------------ the wing at the back

  /** The middles of the bays of the arcade, as the wall toward the balcony counts them. */
  private get bays(): number[] {
    const wide = (ARCADE.x[1] - ARCADE.x[0]) / ARCADE.bays;
    return Array.from({ length: ARCADE.bays }, (_, i) => -ARCADE.x[1] + wide * (i + 0.5));
  }

  private backWing(): void {
    const [[x0, x1], [z0, z1]] = [BACK.x, BACK.z];
    const top = BACK.eave - 0.06;
    const inner = this.back(z0);
    const [a, b] = [-TOWER.x[0], -x0];
    const at = this.bays;
    this.storey(inner, a, b, 0, F[1], GROUND, at.map((u, i): Spot => [u, i === 3 ? "gate" : i % 2 ? "french" : "arch"]), OCHRE, { lit: 0.9 });
    this.storey(inner, a, b, F[1], F[2] + 0.5, F[1], [...at.map((u, i): Spot => [u, i % 2 ? "shut" : "french"])], LIME, { shade: TEAL, lit: 0.6 });
    this.storey(inner, a, b, F[2] + 0.5, top, F[2], [...at.map((u, i): Spot => [u, i % 3 === 0 ? "box" : "shut"])], LIME, { shade: TEAL, lit: 0.5 });
    this.moulding(inner, a, b, top - 0.2, LIME, 1.3);
    for (const i of [1, 3, 5]) this.p.lantern(inner, (at[i] + at[i + 1]) / 2, F[2] + 1.95, 8, 3.7, 1.15);

    const street = this.front(z1);
    const places = spread(x0 + 1.6, x1 - 1.5, 2.95);
    this.storey(street, x0, x1, 0, F[1], GROUND, places.map((u, i): Spot => [u, i === 4 ? "gate" : i % 3 === 1 ? "arch" : "grille"]), LIME, { plain: true });
    this.storey(street, x0, x1, F[1], F[2], F[1], places.map((u, i): Spot => [u, i === 4 || i === 1 || i === 7 ? "balcony" : i % 2 ? "box" : "shut"]), LIME, { shade: TEAL, plain: true });
    this.storey(street, x0, x1, F[2], top, F[2], places.map((u, i): Spot => [u, i % 3 === 1 ? "box" : "shut"]), LIME, { shade: TEAL, plain: true });
    for (const y of [F[1] - 0.2, top - 0.2]) this.moulding(street, x0, x1, y, LIME);
    this.p.lantern(street, places[4] - 1.45, 2.45, 10, 4, 1.25);
    this.p.lantern(street, places[4] + 1.45, 2.45, 10, 4, 1.25);
    this.p.lantern(street, places[1], 2.6, 8, 4, 1.1);
    this.p.lantern(street, places[7], 2.6, 8, 4, 1.1);
    this.storey(this.left(x1), -z1, -TOWER.z[1], ROAD.eave - 0.2, top, F[2] + 0.35, [[-80.9, "small"], [-77.4, "small"]], LIME);
  }

  private backRoof(): void {
    this.p.hipRoof(BACK.x, BACK.z, BACK.eave, 0.36, 0.5, "b", "l", TOWER);
    this.p.chimney(-41.8, 79.4, 10, 12.1);
    this.p.chimney(-51.5, 76.6, 10, 11.9, 0.36);
  }

  private arcade(): void {
    const { p, w } = this;
    const { z, x, thick, spring } = ARCADE;
    const [x0, x1] = x;
    const face = this.back(z);
    const inner = face.behind(thick);
    const wide = (x1 - x0) / ARCADE.bays;
    const holes = this.bays.map((u): Hole => ({ u0: u - wide / 2 + 0.21, u1: u + wide / 2 - 0.21, y0: spring, y1: spring, rise: 1.14, steps: 12 }));
    face.wall(-x1, -x0, spring, F[1], holes, LIME);
    inner.wall(x0, x1, spring, 3.05, holes.map((h) => ({ ...h, u0: -h.u1, u1: -h.u0 })), LIME);
    for (const hole of holes) {
      face.reveal(hole, thick, LIME, 0, false);
      face.band(hole, 0.11, 0, 0.03, STONE);
      const m = (hole.u0 + hole.u1) / 2;
      this.p.plaque(face, m + wide / 2, 2.62, 0.17, this.bays.indexOf(m) % 2 ? ARCS : TILES);
    }
    // Columns of stone, and half ones where the arcade meets the walls.
    for (let i = 0; i <= ARCADE.bays; i++) {
      const cx = x1 - wide * i;
      const cz = z + thick / 2;
      const s = 0.23;
      w.block([cx - s, cx + s], [GROUND, GROUND + 0.16], [cz - s, cz + s], STONE, "u");
      w.block([cx - s, cx + s], [spring - 0.09, spring], [cz - s, cz + s], STONE);
      w.soft(() => w.lathe(cx, cz, [[0.215, GROUND + 0.16], [0.215, GROUND + 0.21], [0.17, GROUND + 0.26], [0.155, GROUND + 0.75], [0.14, spring - 0.31], [0.165, spring - 0.29], [0.145, spring - 0.26], [0.225, spring - 0.09]], 12, STONE));
      w.stopBox([cx - 0.14, cx + 0.14], [GROUND, spring], [cz - 0.14, cz + 0.14], "tu");
    }
    // Between the feet of the arches lies the flat end of each pier.
    const [a, b] = [x0, x1];
    face.tiles(-b, -a, 3.06, 3.21, 0.016, TILES);
    this.moulding(face, -b, -a, 3.22, LIME, 0.8);
    this.moulding(face, -b, -a, 2.96, LIME, 0.55);
    w.ceiling([a, b], [z + thick, BACK.z[0]], 3.05, { ...WOOD, open: 0.8 });
    w.soft(() => {
      for (const px of spread(a + 0.2, b - 0.2, 0.85)) w.block([px - 0.06, px + 0.06], [2.9, 3.05], [z + thick, BACK.z[0]], WOOD, "tfb");
    });
    // The end under the stairs, and the end at the tower.
    this.left(x0).rect(-BACK.z[0], -z, 0, F[1], 0, LIME);
    this.right(TOWER.x[0]).rect(TOWER.z[0], BACK.z[0], 0, F[1], 0, LIME);
    for (const [i, u] of this.bays.entries()) {
      p.body([-u, 2.42, 72.3], 1.35, 0.5);
      p.lamp([-u, 2.18, 72.3], i === 3 ? 26 : 19, 4.4);
    }
    // Rows of tiles along the foot of the inner wall, between the doors.
    const wall = this.back(BACK.z[0]);
    const cuts = this.bays.map((u, i) => [u, i === 3 ? 1.12 : i % 2 ? 0.62 : 0] as const).filter(([, half]) => half > 0);
    let from = -TOWER.x[0];
    for (const [u, half] of cuts) {
      wall.tiles(from, u - half, GROUND, GROUND + 0.6, 0.016, ARCS);
      from = u + half;
    }
    wall.tiles(from, -x0, GROUND, GROUND + 0.6, 0.016, ARCS);
    for (const x of [-42.2, -50.6]) this.bench([x - 0.75, x + 0.75], [73.04, BACK.z[0]], GROUND, false);
    p.garden.pot([-38.9, GROUND, 73.1], 0.27, 0.46, "tree");
    p.garden.pot([-54.1, GROUND, 73.1], 0.27, 0.46, "agave");
  }

  /** The wooden gallery on the arcade, under a roof of its own. */
  private gallery(): void {
    const { p, w } = this;
    const [x0, x1] = [ARCADE.x[0], ARCADE.x[1]];
    const { z } = ARCADE;
    const y = F[1];
    const line = z + 0.18;
    w.floor([x0, x1], [z, BACK.z[0]], y, PAVING);
    const wide = (x1 - x0) / ARCADE.bays;
    const face = this.back(line);
    const posts = Array.from({ length: ARCADE.bays + 1 }, (_, i) => -x1 + (i === 0 ? 0.09 : i === ARCADE.bays ? wide * i - 0.09 : wide * i));
    const [low, high] = [5.42, 5.62];
    for (const u of posts) {
      face.box(u - 0.075, u + 0.075, y, low, -0.075, 0.075, WOOD, "tu");
      w.soft(() => {
        face.box(u - 0.11, u + 0.11, y, y + 0.14, -0.11, 0.11, STONE, "u");
        face.box(u - 0.42, u + 0.42, low - 0.13, low, -0.07, 0.07, WOOD);
        face.box(u - 0.24, u + 0.24, low - 0.24, low - 0.13, -0.07, 0.07, WOOD);
      });
    }
    face.box(-x1, -STAIR.x[0], low, high, -0.09, 0.09, WOOD, "");
    // The balustrade: boards cut to the shape of a vase.
    w.stop([face.at(-x1, y, 0), face.at(-x0, y, 0), face.at(-x0, y + 1, 0), face.at(-x1, y + 1, 0)]);
    w.soft(() => {
      face.box(-x1, -x0, y + 0.93, y + 1, -0.05, 0.05, WOOD, "lr");
      face.box(-x1, -x0, y + 0.09, y + 0.15, -0.035, 0.035, WOOD, "lr");
      const cut: P2[] = [[0.04, 0.15], [0.03, 0.24], [0.058, 0.42], [0.022, 0.68], [0.045, 0.8], [0.045, 0.93]];
      for (const u of spread(-x1 + 0.1, -x0 - 0.1, 0.155)) {
        // Drawn as strips, because a fan over a hollow outline would fill it.
        for (let k = 1; k < cut.length; k++) {
          const [[h0, v0], [h1, v1]] = [cut[k - 1], cut[k]];
          w.poly([face.at(u - h0, y + v0, 0.012), face.at(u + h0, y + v0, 0.012), face.at(u + h1, y + v1, 0.012), face.at(u - h1, y + v1, 0.012)], face.dir(0, 0, 1), WOOD, [[0, v0], [0.08, v0], [0.08, v1], [0, v1]]);
        }
      }
    });
    const roof = { out: 0.52, y: 5.72, slope: 0.3 };
    p.roof({ face, u0: -x1, u1: -STAIR.x[0], out: roof.out, y: roof.y, run: BACK.z[0] - line + roof.out, slope: roof.slope, fine: true });
    p.eave(face, -x1, -STAIR.x[0], roof.out, roof.y, roof.slope, 0.485, -(BACK.z[0] - line));
    for (const i of [0, 2, 4, 6]) p.garden.trough(face, this.bays[i] - 0.95, this.bays[i] + 0.95, y + 0.72, 0.05);
    for (const i of [1, 3, 5]) {
      p.body([-this.bays[i], 5.15, 72.2], 1.1, 0.75);
      p.lamp([-this.bays[i], 4.95, 72.2], 13, 4.2);
    }
    for (const [i, what] of [[0, "bloom"], [2, "agave"], [5, "bush"]] as const) p.garden.pot([-this.bays[i] - 1.2, y, 73.2], 0.2, 0.34, what);
    // A bougainvillea climbs the last column and lies on the roof of the gallery.
    p.garden.climber(this.back(z), [[55.3, 0.1], [55.5, 1.4], [55.3, 2.9], [55.6, 4.2], [54.9, 5.5]], 0.8);
    p.garden.overhang(face, 54.2, 5.95, 1.7, 0.9, 60);
  }

  // ------------------------------------------------------------------ the tower

  private tower(): void {
    const { p, w } = this;
    const [[x0, x1], [z0, z1]] = [TOWER.x, TOWER.z];
    const { sill } = TOWER;
    const face = this.back(z0);
    const m = -(x0 + x1) / 2;
    const [u0, u1] = [-x1, -x0];
    const door: Hole = { u0: m - 0.85, u1: m + 0.85, y0: GROUND, y1: 1.75, rise: 0.85, steps: 12 };
    w.flat([face.at(u0, 0), face.at(u1, 0), face.at(u1, F[1]), face.at(u0, F[1])], () => {
      face.wall(u0, u1, 0, F[1], [door], LIME);
      this.plankDoor(face, door, LIME, TEAL);
    });
    face.band(door, 0.3, 0, 0.022, TILES, true);
    face.band({ ...door, u0: door.u0 - 0.3, u1: door.u1 + 0.3, rise: 1.15 }, 0.09, 0, 0.06, STONE, true);
    const slits: Spot[] = [[m - 1.35, "small"], [m + 1.35, "small"]];
    this.storey(face, u0, u1, F[1], F[2], F[1], [slits[0], [m, "arch"], slits[1]], LIME, { lit: 1 });
    // The tall window with the finest balcony of the house.
    const tall: Hole = { u0: m - 0.62, u1: m + 0.62, y0: F[2], y1: F[2] + 1.75, rise: 0.62, steps: 10 };
    w.flat([face.at(u0, F[2]), face.at(u1, F[2]), face.at(u1, sill), face.at(u0, sill)], () => {
      face.wall(u0, u1, F[2], sill, [tall], LIME);
      p.window(face, tall, F[2], LIME, { deep: 0.3, door: true, bars: 4, lit: 1 });
    });
    face.band(tall, 0.15, 0, 0.02, TILES, true);
    face.band({ ...tall, u0: tall.u0 - 0.15, u1: tall.u1 + 0.15, rise: 0.77 }, 0.08, 0, 0.055, STONE, true);
    p.balcony(face, m - 1.25, m + 1.25, F[2], 0.85, LIME);
    for (const u of [m - 1.6, m + 1.6]) p.lantern(face, u, 2.65, 11, 4.2, 1.35);
    p.lantern(face, m + 1.5, F[2] + 1.9, 7, 3.6, 1.1);

    const road = this.left(x1);
    road.rect(-z1, -z0, ROAD.eave - 0.2, F[2] + 0.4, 0, LIME);
    this.storey(road, -z1, -z0, F[2] + 0.4, sill, F[2] + 0.7, [[-72.9, "arch"]], LIME, { lit: 1 });
    const court = this.right(x0);
    court.rect(z0, z1, F[1], F[2], 0, LIME);
    this.storey(court, z0, z1, F[2], sill, F[2], [[72, "small"]], LIME, { lit: 1 });
    this.front(z1).rect(x0, x1, BACK.eave - 0.3, sill, 0, LIME);
    for (const [f, a, b] of this.towerSides()) {
      for (const y of [sill - 0.42, sill - 0.06]) this.moulding(f, a - 0.05, b + 0.05, y, LIME, 0.8);
      f.tiles(a, b, sill - 0.27, sill - 0.09, 0.016, CHEQUER, 0.18);
    }
    p.garden.climber(face, [[u1 - 0.2, 0.1], [u1 - 0.35, 2], [u1 - 0.2, 4], [u1 - 0.5, 5.6], [u1 - 1.1, 6.3]], 0.6);
  }

  private towerSides(): [Face, number, number][] {
    const [[x0, x1], [z0, z1]] = [TOWER.x, TOWER.z];
    return [
      [this.back(z0), -x1, -x0],
      [this.front(z1), x0, x1],
      [this.left(x1), -z1, -z0],
      [this.right(x0), z0, z1],
    ];
  }

  /** The open room on the tower: three arches to each side, a lamp, and a pointed roof with a weather vane. */
  private towerRoom(): void {
    const { p, w } = this;
    const [[x0, x1], [z0, z1]] = [TOWER.x, TOWER.z];
    const { sill, wall } = TOWER;
    const [low, spring] = [sill + 0.55, sill + 1.55];
    const thick = 0.3;
    for (const [f, a, b] of this.towerSides()) {
      const bay = (b - a - 0.7) / 3;
      const holes = [0, 1, 2].map((i): Hole => {
        const m = a + 0.35 + bay * (i + 0.5);
        return { u0: m - 0.54, u1: m + 0.54, y0: low, y1: spring, rise: 0.54, steps: 9 };
      });
      f.wall(a, b, sill, wall, holes, LIME);
      for (const hole of holes) {
        f.reveal(hole, thick, LIME);
        f.band(hole, 0.08, 0, 0.03, STONE);
        w.soft(() => f.prism([[0, low - 0.05], [0.07, low - 0.05], [0.07, low - 0.01], [-0.05, low + 0.004]], hole.u0 - 0.06, hole.u1 + 0.06, PAVING));
      }
      w.soft(() => {
        for (const m of [a + 0.35 + bay, a + 0.35 + bay * 2]) f.box(m - (bay - 1.08) / 2 - 0.03, m + (bay - 1.08) / 2 + 0.03, spring - 0.07, spring, -thick, 0.035, STONE);
      });
      f.tiles(a, b, wall - 0.24, wall - 0.09, 0.016, TILES);
      f.behind(thick).wall(-b + thick, -a - thick, sill, wall, holes.map((h) => ({ ...h, u0: -h.u1, u1: -h.u0 })), OCHRE);
    }
    // The roof of the back wing ends under this floor.
    w.floor([x0, x1], [z0, z1], sill + 0.15, PAVING);
    w.ceiling([x0, x1], [z0, z1], wall, WOOD);
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    w.soft(() => {
      for (const x of [cx - 1.1, cx, cx + 1.1]) w.block([x - 0.07, x + 0.07], [wall - 0.18, wall], [z0 + thick, z1 - thick], WOOD, "tfb");
    });
    p.body([cx, wall - 0.75, cz], 2.4, 0.6);
    p.lamp([cx, wall - 1.05, cz], 34, 4.8);
    const peak = p.hipRoof(TOWER.x, TOWER.z, wall + 0.03, 0.6, 0.42, "fbrl");
    // A ball and a weather vane with a star.
    w.soft(() => {
      w.lathe(cx, cz, [[0.16, peak - 0.05], [0.12, peak + 0.06], [0.05, peak + 0.1], [0.1, peak + 0.2], [0.1, peak + 0.26], [0.03, peak + 0.34], [0.012, peak + 0.4], [0.01, peak + 0.86]], 12, IRON);
      const star = peak + 0.74;
      w.block([cx - 0.36, cx + 0.32], [peak + 0.5, peak + 0.525], [cz - 0.01, cz + 0.01], IRON);
      for (let i = 0; i < 10; i++) {
        const at = (k: number): P3 => {
          const a = (k / 10) * Math.PI * 2 + Math.PI / 2;
          const s = k % 2 ? 0.05 : 0.12;
          return [cx + Math.cos(a) * s, star + Math.sin(a) * s, cz];
        };
        for (const side of [-1, 1]) w.poly([[cx, star, cz + 0.02 * side], at(i), at(i + 1)], [0, 0, side], BRONZE);
      }
    });
    w.stopBox([cx - 0.05, cx + 0.05], [peak - 0.05, peak + 0.4], [cz - 0.05, cz + 0.05], "u");
  }

  // ------------------------------------------------------------------ the wing on the visitor's right

  /** Two floors with a terrace on top. */
  private step(): void {
    const { p } = this;
    const [[x0, x1], [z0, z1]] = [STEP.x, STEP.z];
    const { top } = STEP;
    const face = this.back(z0);
    this.storey(face, -x1, -x0, 0, F[1], GROUND, [[59.6, "arch"], [62.7, "door"], [65.7, "arch"]], ROSE, { lit: 0.8 });
    this.storey(face, -x1, -x0, F[1], top, F[1], [[59.7, "shut"], [62.7, "balcony"], [65.8, "shut"]], ROSE, { lit: 0.7 });
    const court = this.left(x1);
    this.storey(court, -z1, -z0, 0, F[1], GROUND, [[-63.1, "grille"]], ROSE);
    this.storey(court, -z1, -z0, F[1], top, F[1], [[-69.4, "small"], [-66.4, "box"], [-63.1, "shut"]], ROSE, { lit: 0.7 });
    this.storey(this.right(x0), z0, z1, 0, F[1], GROUND, [[63.6, "grille"]], ROSE);
    this.storey(this.right(x0), z0, z1, F[1], top, F[1], [[63.6, "box"]], ROSE);
    for (const [f, a, b] of [[face, -x1, -x0], [court, -z1, -z0], [this.right(x0), z0, z1]] as const) this.moulding(f, a, b, F[1] - 0.2, ROSE);
    for (const u of [61.7, 63.7]) p.lantern(face, u, 2.5, 9, 4, 1.2);
    for (const u of [61.15, 64.25]) p.lantern(face, u, F[1] + 1.9, 8, 3.8, 1.1);
    p.garden.climber(face, [[67.2, 0.1], [67, 1.8], [67.1, 3.4], [66.7, 5.2], [65.9, 6.5]], 0.7);
  }

  private stepTerrace(): void {
    const { p, w } = this;
    const [[x0, x1], [z0, z1]] = [STEP.x, STEP.z];
    const { top } = STEP;
    w.floor([x0, x1], [z0, z1], top, PAVING);
    for (const [face, a, b] of [[this.back(z0), -x1, -x0], [this.left(x1), -z1, -z0 - 0.22], [this.right(x0), z0 + 0.22, z1]] as const) {
      this.parapet(face, a, b, top, 0.88, ROSE);
      this.moulding(face, a, b, top - 0.12, ROSE);
    }
    this.pergola([x0 + 0.5, -62.4], [66, z1 - 0.35], top, 2.35, 1.4);
    this.table(-60.4, 64, top);
    this.bench([-66.8, -64.6], [66.2, 66.9], top);
    p.garden.pot([-58.7, top, 62.3], 0.3, 0.5, "tree");
    p.garden.pot([-66.8, top, 62.3], 0.3, 0.5, "agave");
    p.garden.pot([-62.6, top, 62.1], 0.24, 0.38, "bloom");
    p.garden.pot([-58.7, top, 70.8], 0.26, 0.42, "bloom");
    p.garden.overhang(this.back(z0), 60.6, top + 0.92, 1.4, 1.3, 60);
  }

  /** The highest house, four floors. */
  private highest(): void {
    const { p } = this;
    const [[x0, x1], [z0, z1]] = [HIGHEST.x, HIGHEST.z];
    const top = HIGHEST.eave - 0.06;
    const face = this.back(z0);
    this.storey(face, -x1, -x0, F[2], F[3], F[2], [[59.7, "arch"], [62.7, "door"], [65.8, "arch"]], LIME, { lit: 1 });
    this.storey(face, -x1, -x0, F[3], top, F[3], [[59.7, "shut"], [62.7, "balcony"], [65.8, "shut"]], LIME, { shade: TEAL, lit: 0.7 });
    const road = this.left(x1);
    road.rect(-z1, -z0, F[1], F[3], 0, LIME);
    this.storey(road, -z1, -z0, F[3], top, F[3], [[-81.4, "small"], [-73.4, "shut"]], LIME, { shade: TEAL });
    const far = this.right(x0);
    far.rect(z0, z1, 0, F[1], 0, LIME);
    this.storey(far, z0, z1, F[1], F[2], F[1], [[81.1, "shut"]], LIME, { shade: TEAL });
    this.storey(far, z0, z1, F[2], F[3], F[2] + 0.5, [[73.4, "small"], [77, "small"], [80.7, "small"]], LIME);
    this.storey(far, z0, z1, F[3], top, F[3], [[73.4, "shut"], [77, "balcony"], [80.7, "shut"]], LIME, { shade: TEAL });
    const street = this.front(z1);
    const places = [-66, -62.75, -59.5];
    this.storey(street, x0, x1, 0, F[1], GROUND, [[places[0], "grille"], [places[1], "gate"], [places[2], "grille"]], LIME);
    this.storey(street, x0, x1, F[1], F[2], F[1], places.map((u, i): Spot => [u, i === 1 ? "balcony" : "shut"]), LIME, { shade: TEAL });
    this.storey(street, x0, x1, F[2], F[3], F[2], places.map((u): Spot => [u, "box"]), LIME, { shade: TEAL });
    this.storey(street, x0, x1, F[3], top, F[3], places.map((u, i): Spot => [u, i === 1 ? "french" : "shut"]), LIME, { shade: TEAL });
    p.rail(street.at(-63.5, F[3], 0.09), street.at(-62, F[3], 0.09), 0.95);
    for (const [f, a, b] of [[face, -x1, -x0], [road, -z1, -z0], [far, z0, z1], [street, x0, x1]] as const) {
      this.moulding(f, a, b, top - 0.2, LIME, 1.3);
      f.tiles(a, b, top - 0.42, top - 0.27, 0.016, ARCS);
    }
    for (const u of [61.7, 63.7]) p.lantern(face, u, F[2] + 2.3, 9, 4, 1.15);
    for (const u of [61.15, 64.25]) p.lantern(face, u, F[3] + 1.8, 7, 3.6, 1.1);
    p.lantern(street, -64.3, 2.45, 9, 4, 1.2);
    p.lantern(street, -61.2, 2.45, 9, 4, 1.2);
    p.hipRoof(HIGHEST.x, HIGHEST.z, HIGHEST.eave, 0.32, 0.55);
    p.chimney(-64.6, 78.8, 13.2, 14.85, 0.4);
  }

  // ------------------------------------------------------------------ the garden house behind on the right

  private gardenHouse(): void {
    const { p } = this;
    const [[x0, x1], [z0, z1]] = [GARDEN_HOUSE.x, GARDEN_HOUSE.z];
    const top = GARDEN_HOUSE.eave - 0.06;
    const face = this.back(z0);
    face.rect(-x1, -x0, 0, F[1], 0, SAND);
    this.storey(face, -x1, -x0, F[1], top, F[1], [[69.4, "shut"], [72.2, "box"], [74.8, "small"]], SAND, { lit: 0.7 });
    const far = this.right(x0);
    this.storey(far, z0, z1, 0, F[1], GROUND, [[69, "grille"], [73, "door"], [77, "grille"]], SAND);
    this.storey(far, z0, z1, F[1], top, F[1], [[69, "shut"], [73, "box"], [77, "shut"]], SAND);
    const yard = this.front(z1);
    this.storey(yard, x0, x1, 0, F[1], GROUND, [[-74.2, "arch"], [-71.7, "door"], [-69.2, "arch"]], SAND);
    this.storey(yard, x0, x1, F[1], top, F[1], [[-74.2, "shut"], [-71.7, "shut"], [-69.2, "shut"]], SAND);
    this.left(x1).rect(-z1, -z0, 0, top, 0, SAND);
    // The air ends a hand before this wall. No drone fits there, so it is kept out of the whole strip.
    this.w.stopBox([X0, x0], [0, top], [z0, z1]);
    p.lantern(yard, -73, 2.5, 8, 4, 1.1);
    p.lantern(far, 74.4, 2.5, 8, 4, 1.1);
    p.hipRoof(GARDEN_HOUSE.x, GARDEN_HOUSE.z, GARDEN_HOUSE.eave, 0.34, 0.5);

    const [[a0, a1], [b0, b1]] = [KITCHEN.x, KITCHEN.z];
    const low = KITCHEN.eave - 0.05;
    this.storey(this.back(b0), -a1, -a0, 0, low, GROUND, [[70.9, "box"], [73.2, "door"]], OCHRE, { lit: 1 });
    this.storey(this.left(a1), -b1, -b0, 0, low, GROUND, [[-63.4, "arch"]], OCHRE, { lit: 1 });
    this.storey(this.right(a0), b0, b1, 0, low, GROUND, [[63.4, "grille"]], OCHRE, { lit: 1 });
    p.lantern(this.back(b0), 72.1, 2.3, 9, 4, 1.15);
    p.hipRoof([a0, a1], [b0, b1], KITCHEN.eave, 0.36, 0.5, "b", "f");
    p.chimney(-74, 64.6, 3.5, 5.3, 0.5);
  }

  // ------------------------------------------------------------------ the patio

  /** Stairs with painted risers from the patio to the gallery. */
  private stair(): void {
    const { p, w } = this;
    const { x, z, steps } = STAIR;
    const [x0, x1] = [x[0], x[1] - 0.2];
    const rise = (F[1] - GROUND) / steps;
    const deep = (z[1] - z[0]) / (steps - 1);
    const kinds = [TILES, ARCS, CHEQUER];
    w.soft(() => {
      for (let i = 0; i < steps; i++) {
        const [at, y] = [z[0] + deep * i, GROUND + rise * i];
        this.back(at).rect(-x1, -x0, y, y + rise, 0, kinds[i % 3], [[0, 0], [8, 0], [8, 1], [0, 1]]);
        if (i < steps - 1) w.block([x0, x1], [y + rise - 0.03, y + rise], [at - 0.025, at + deep], PAVING, "flr", 0.3);
      }
    });
    w.stop([[x0, GROUND + rise + 0.03, z[0] - 0.03], [x1, GROUND + rise + 0.03, z[0] - 0.03], [x1, F[1] + 0.03, z[1]], [x0, F[1] + 0.03, z[1]]]);
    w.stop([[x0, GROUND, z[0] - 0.03], [x1, GROUND, z[0] - 0.03], [x1, GROUND + rise + 0.03, z[0] - 0.03], [x0, GROUND + rise + 0.03, z[0] - 0.03]]);
    // The landing before the gallery.
    w.floor([x0, x[1]], [z[1], BACK.z[0]], F[1], PAVING);
    // Its side: a wall that climbs with the steps, capped with clay.
    const [from, to] = [z[0] - 0.35, ARCADE.z];
    const height = (at: number): number => Math.min(F[1] + 0.95, GROUND + 0.95 + ((at - z[0] + 0.2) / (z[1] - z[0])) * (F[1] - GROUND));
    const cuts = [from, z[1] - 0.2, to];
    for (const [face, sign] of [[this.left(x[1]), -1], [this.right(x1), 1]] as const) {
      for (let i = 1; i < cuts.length; i++) {
        const line: P2[] = [[cuts[i - 1], 0], [cuts[i], 0], [cuts[i], height(cuts[i])], [cuts[i - 1], height(cuts[i - 1])]];
        const points = line.map(([a, y]) => face.at(a * sign, y));
        w.poly(points, face.dir(0, 0, 1), LIME);
      }
    }
    this.back(from).rect(-x[1], -x1, 0, height(from), 0, LIME);
    this.front(to).rect(x1, x[1], F[1], height(to), 0, LIME);
    const cap: Paint = { part: PART.clay, color: new Color(1, 0.92, 0.84), use: 1 };
    for (let i = 1; i < cuts.length; i++) {
      const [a, b] = [cuts[i - 1] - (i === 1 ? 0.04 : 0), cuts[i]];
      const [ya, yb] = [height(cuts[i - 1]), height(b)];
      const n = Math.max(1, Math.round((b - a) / 0.3));
      const [l, r] = [x1 - 0.04, x[1] + 0.04];
      w.poly([[l, ya + 0.05, a], [r, ya + 0.05, a], [r, yb + 0.05, b], [l, yb + 0.05, b]], [0, 1, 0], cap, [[0.05, 0], [0.95, 0], [0.95, n], [0.05, n]]);
      w.soft(() => {
        for (const [sx, nx] of [[l, -1], [r, 1]]) w.poly([[sx, ya, a], [sx, yb, b], [sx, yb + 0.05, b], [sx, ya + 0.05, a]], [nx, 0, 0], cap, [[0, 0], [n, 0], [n, 0.9], [0, 0.9]]);
        w.poly([[l, ya, a], [r, ya, a], [r, ya + 0.05, a], [l, ya + 0.05, a]], [0, 0, -1], cap, [[0, 0], [1, 0], [1, 0.9], [0, 0.9]]);
      });
    }
    // The post at its foot carries a pot, and a row of tiles climbs beside the steps.
    p.garden.pot([(x1 + x[1]) / 2, height(from) + 0.05, from + 0.17], 0.13, 0.22, "agave");
    const side = this.left(x[1]);
    side.tiles(-69.8, -68.3, 0.9, 1.8, 0.016, TILES);
    side.tiles(-69.95, -68.15, 0.75, 0.9, 0.016, ARCS);
    this.bench([x[1] + 0.02, x[1] + 0.5], [68.1, 70], GROUND, false);
    p.lantern(side, -66.9, 1.9, 7, 3.6);
  }

  private fountain(): void {
    const { p, w } = this;
    const { x, z } = AXIS;
    // A star with eight points: two squares, one turned by an eighth.
    const star = (r: number, y: number): P3[] =>
      Array.from({ length: 16 }, (_, i) => {
        const a = (i / 16) * Math.PI * 2 + Math.PI / 8;
        const s = i % 2 ? r * 0.765 : r;
        return [x + Math.cos(a) * s, y, z + Math.sin(a) * s];
      });
    const ring = (outer: P3[], inner: P3[], n: (i: number) => P3, paint: Paint): void => {
      for (let i = 0; i < 16; i++) {
        const k = (i + 1) % 16;
        const long = Math.hypot(outer[k][0] - outer[i][0], outer[k][2] - outer[i][2]) / 0.15;
        const high = Math.max(1, Math.round(Math.hypot(outer[i][0] - inner[i][0], outer[i][1] - inner[i][1], outer[i][2] - inner[i][2]) / 0.15));
        w.poly([outer[i], outer[k], inner[k], inner[i]], n(i), paint, [[0, 0], [long, 0], [long, high], [0, high]]);
      }
    };
    const side = (r: number, sign: number) => (i: number): P3 => {
      const [a, b] = [star(r, 0)[i], star(r, 0)[(i + 1) % 16]];
      const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
      return [(sign * (b[2] - a[2])) / l, 0, (-sign * (b[0] - a[0])) / l];
    };
    const [r, top] = [2.35, 0.62];
    const up = (): P3 => [0, 1, 0];
    ring(star(r + 0.28, GROUND), star(r + 0.28, GROUND + 0.13), side(r + 0.28, 1), STONE);
    ring(star(r + 0.28, GROUND + 0.13), star(r, GROUND + 0.13), up, STONE);
    ring(star(r, GROUND + 0.13), star(r, top - 0.06), side(r, 1), TILES);
    ring(star(r + 0.06, top - 0.06), star(r + 0.06, top), side(r, 1), STONE);
    ring(star(r + 0.06, top), star(r - 0.32, top), up, STONE);
    ring(star(r - 0.32, top), star(r - 0.32, 0.2), side(r - 0.32, -1), GLAZE);
    const pool = star(r - 0.32, 0.44);
    w.poly([[x, 0.44, z], ...pool, pool[0]], [0, 1, 0], { part: PART.water, color: new Color(0.03, 0.17, 0.2) });
    // The stem, its two bowls, and the water that runs over their edges.
    const bowl = (y: number, r0: number): P2[] => [[0.13, y - 0.2], [r0 * 0.5, y - 0.12], [r0 * 0.88, y - 0.02], [r0, y + 0.08], [r0 * 0.96, y + 0.12], [r0 * 0.86, y + 0.06]];
    w.soft(() => {
      w.lathe(x, z, [[0.34, 0.2], [0.34, 0.66], [0.2, 0.74], [0.14, 1.1], [0.2, 1.22], [0.13, 1.3]], 16, STONE);
      w.lathe(x, z, bowl(1.42, 0.86), 28, STONE);
      w.lathe(x, z, [[0.12, 1.4], [0.09, 1.75], [0.14, 1.84], [0.08, 1.9]], 12, STONE);
      w.lathe(x, z, bowl(2.0, 0.44), 20, STONE);
      w.lathe(x, z, [[0.07, 2.0], [0.05, 2.22], [0.1, 2.3], [0.1, 2.38], [0.02, 2.5]], 10, STONE);
      for (const [y, s] of [[1.5, 0.78], [2.08, 0.4]] as const) w.poly(Array.from({ length: 20 }, (_, i): P3 => [x + Math.cos((i / 20) * -6.2832) * s, y, z + Math.sin((i / 20) * -6.2832) * s]), [0, 1, 0], { part: PART.water, color: new Color(0.05, 0.12, 0.13) });
      // Thin streams run over both edges and fall in a bow.
      for (const [count, r0, y0, y1, out] of [[8, 0.43, 2.12, 1.5, 0.16], [12, 0.84, 1.54, 0.44, 0.27]] as const)
        for (let i = 0; i < count; i++) {
          const a = ((i + 0.5) / count) * Math.PI * 2;
          const at = (t: number): P3 => [x + Math.cos(a) * (r0 + out * t), y0 + (y1 - y0) * t * t, z + Math.sin(a) * (r0 + out * t)];
          w.tube([0, 0.3, 0.55, 0.8, 1].map(at), 0.017, 4, { part: PART.wire, color: new Color(0.62, 0.74, 0.78), use: 1, seed: this.rnd() });
        }
    });
    for (const [s, y0, y1] of [[0.34, 0.2, 1.3], [0.84, 1.34, 1.54], [0.44, 1.92, 2.5]]) w.stopBox([x - s * 0.78, x + s * 0.78], [y0, y1], [z - s * 0.78, z + s * 0.78]);
    p.lamp([x, 0.75, z - 1.2], 9, 3.4);
    p.lamp([x, 0.75, z + 1.2], 9, 3.4);

    // A narrow channel of blue tiles leads its water to the arcade.
    const [c0, c1] = [z + r + 0.5, ARCADE.z - 0.9];
    w.floor([x - 0.2, x + 0.2], [c0, c1], GROUND + 0.02, { part: PART.water, color: new Color(0.03, 0.17, 0.2) });
    for (const s of [-1, 1]) w.block(s < 0 ? [x - 0.35, x - 0.2] : [x + 0.2, x + 0.35], [GROUND - 0.04, GROUND + 0.05], [c0 - 0.15, c1 + 0.15], GLAZE, "u", 0.15);
    for (const at of [c0 - 0.15, c1]) w.block([x - 0.2, x + 0.2], [GROUND - 0.04, GROUND + 0.05], [at, at + 0.15], GLAZE, "u", 0.15);
  }

  /** Beds with box hedges and orange trees, and the old olive tree with its round bench. */
  private patio(): void {
    const { p, w } = this;
    const { garden } = p;
    const y = GROUND;
    const beds: [P2, P2][] = [
      [[-54.9, -48.6], [59, 62.4]],
      [[-44.2, -39.4], [59, 62.4]],
      [[-54.9, -49.6], [67.3, 69.4]],
      [[-43.2, -38.6], [67.3, 69.4]],
    ];
    for (const [x, z] of beds) {
      garden.hedge(x, z, y);
      garden.bed(grown(x, -0.6), grown(z, -0.6), y, Math.round((x[1] - x[0]) * 2.4), ["lavender", "bloom", "sage"]);
      for (const tree of ORANGES) if (tree.x > x[0] && tree.x < x[1] && tree.z > z[0] && tree.z < z[1]) garden.tree([tree.x, tree.y, tree.z], tree.tall, tree.fruit);
    }
    // The bench round the olive tree has eight sides of painted tiles.
    const { x: ox, z: oz } = OLIVE;
    const at = (r: number, h: number, i: number): P3 => [ox + Math.cos(((i + 0.5) / 8) * Math.PI * 2) * r, h, oz + Math.sin(((i + 0.5) / 8) * Math.PI * 2) * r];
    for (let i = 0; i < 8; i++) {
      const a = ((i + 1) / 8) * Math.PI * 2;
      const [n, wide]: [P3, number] = [[Math.cos(a), 0, Math.sin(a)], 7];
      w.poly([at(1.42, y, i), at(1.42, y, i + 1), at(1.42, y + 0.42, i + 1), at(1.42, y + 0.42, i)], n, CHEQUER, [[0, 0], [wide, 0], [wide, 3], [0, 3]]);
      w.poly([at(1.48, y + 0.42, i), at(1.48, y + 0.42, i + 1), at(1.48, y + 0.48, i + 1), at(1.48, y + 0.48, i)], n, STONE);
      w.poly([at(1.48, y + 0.48, i), at(1.48, y + 0.48, i + 1), at(0.95, y + 0.48, i + 1), at(0.95, y + 0.48, i)], [0, 1, 0], STONE);
      w.poly([[ox, y + 0.43, oz], at(0.95, y + 0.43, i), at(0.95, y + 0.43, i + 1)], [0, 1, 0], { part: PART.earth, color: new Color("#8a6a48") });
    }
    garden.olive([ox, OLIVE.y, oz], OLIVE.tall);
    p.body([ox + 1.1, 2.75, oz - 0.5], 1.2, 0.9);
    p.lamp([ox + 1.1, 2.4, oz - 0.5], 12, 4.4);
    for (const [px, pz, what] of [[-37.4, 70.1, "tree"], [-31.8, 67.4, "bloom"], [-31.8, 62.9, "agave"], [-55.9, 59, "tree"], [-55.9, 63.4, "bloom"], [-49.4, 64.9, "agave"], [-43.4, 64.9, "agave"]] as const) garden.pot([px, y, pz], what === "tree" ? 0.32 : 0.25, what === "tree" ? 0.52 : 0.4, what);
    // Two low stone posts with lanterns light the crossing of the ways.
    for (const [lx, lz] of [[-48.1, 58], [-44.7, 58], [-38.2, 66.9], [-38.2, 62.9]] as const) {
      w.block([lx - 0.13, lx + 0.13], [y, y + 0.95], [lz - 0.13, lz + 0.13], LIME, "u");
      w.soft(() => w.block([lx - 0.17, lx + 0.17], [y + 0.95, y + 1.01], [lz - 0.17, lz + 0.17], STONE));
      p.body([lx, y + 1.25, lz], 1.05);
      w.stopBox([lx - 0.1, lx + 0.1], [y + 1, y + 1.4], [lz - 0.1, lz + 0.1], "u");
      p.lamp([lx, y + 1.2, lz], 9, 3.8);
    }
  }

  // ------------------------------------------------------------------ the gate, the walls and the ground

  /** The gate toward the balcony: an arch under a curved gable, with a bell. */
  private gate(): void {
    const { p, w } = this;
    const { x } = AXIS;
    const { z } = WALL;
    const deep = 0.6;
    const half = 1.95;
    const [high, niche] = [3.45, 0.3];
    const hole: Hole = { u0: -1, u1: 1, y0: GROUND, y1: 2.15, rise: 1, steps: 14 };
    // A round top between two hollow shoulders, as a height for each place across it.
    const topAt = (u: number): number => {
      const a = Math.min(1, Math.abs(u) / half);
      return high + (a < 0.42 ? 0.66 + 0.84 * Math.sqrt(1 - (a / 0.42) ** 2) : 0.66 * (1 - Math.sin(((a - 0.42) / 0.58) * (Math.PI / 2))) + 0.02);
    };
    const across = [...spread(-half, -niche, 0.2), ...spread(-niche, niche, 0.08).slice(1, -1), ...spread(niche, half, 0.2)];
    const cap: Paint = { part: PART.clay, color: new Color(1, 0.92, 0.84), use: 1 };
    for (const [f, m] of [[this.back(z - deep / 2), -x], [this.front(z + deep / 2), x]] as const) {
      f.wall(m - half, m + half, 0, high, [{ ...hole, u0: m - 1, u1: m + 1 }], LIME);
      f.band({ ...hole, u0: m - 1, u1: m + 1 }, 0.15, 0, 0.02, TILES, true);
      f.band({ ...hole, u0: m - 1.15, u1: m + 1.15, rise: 1.15 }, 0.08, 0, 0.05, STONE, true);
      w.soft(() => {
        for (const u of [m - half + 0.3, m + half - 0.3]) f.box(u - 0.3, u + 0.3, 0, 0.55, 0, 0.09, STONE, "bu");
        f.prism([[0, high - 0.1], [0.05, high - 0.1], [0.09, high - 0.04], [0.09, high + 0.02], [0, high + 0.05]], m - half - 0.06, m + half + 0.06, STONE);
      });
      for (let i = 1; i < across.length; i++) {
        const [a, b] = [m + across[i - 1], m + across[i]];
        const [ya, yb] = [topAt(across[i - 1]), topAt(across[i])];
        const arch = (u: number): number => high + 0.72 + Math.sqrt(Math.max(0, niche * niche - u * u));
        const strip = (la: number, lb: number, ta: number, tb: number): void => w.poly([f.at(a, la), f.at(b, lb), f.at(b, tb), f.at(a, ta)], f.dir(0, 0, 1), LIME);
        if (Math.abs(across[i - 1] + across[i]) / 2 < niche) {
          w.soft(() => {
            strip(high, high, high + 0.3, high + 0.3);
            strip(arch(across[i - 1]), arch(across[i]), ya, yb);
          });
          // The bell leaves no way through, so the drone meets a whole wall there.
          w.stop([f.at(a, high), f.at(b, high), f.at(b, yb), f.at(a, ya)]);
        } else strip(high, high, ya, yb);
        const l = Math.hypot(b - a, yb - ya) || 1;
        const n = f.dir(-(yb - ya) / l, (b - a) / l, 0);
        w.poly([f.at(a, ya, 0.05), f.at(b, yb, 0.05), f.at(b, yb, -deep / 2), f.at(a, ya, -deep / 2)], n, cap, [[0.05, i], [0.05, i + 0.94], [0.95, i + 0.94], [0.95, i]]);
        w.soft(() => w.poly([f.at(a, ya - 0.045, 0.05), f.at(b, yb - 0.045, 0.05), f.at(b, yb, 0.05), f.at(a, ya, 0.05)], f.dir(0, 0, 1), cap, [[i, 0], [i + 0.94, 0], [i + 0.94, 0.9], [i, 0.9]]));
      }
      const bell: Hole = { u0: m - niche, u1: m + niche, y0: high + 0.3, y1: high + 0.72, rise: niche, steps: 8 };
      f.band(bell, 0.06, 0, 0.03, STONE);
      w.soft(() => f.reveal(bell, deep / 2, LIME));
      f.tiles(m - 0.15, m + 0.15, high + 1.08, high + 1.38, 0.016, TILES);
      for (const s of [-1.5, 1.5]) p.lantern(f, m + s, 2.55, 10, 4, 1.2);
    }
    const face = this.back(z - deep / 2);
    face.reveal({ ...hole, u0: -x - 1, u1: -x + 1 }, deep, LIME, 0, false);
    for (const s of [-1, 1]) this[s < 0 ? "right" : "left"](x + s * half).rect(s < 0 ? z - deep / 2 : -z - deep / 2, s < 0 ? z + deep / 2 : -z + deep / 2, 0, high + 0.02, 0, LIME);
    w.soft(() => {
      w.lathe(x, z, [[0.2, high + 0.4], [0.16, high + 0.49], [0.115, high + 0.7], [0.06, high + 0.78], [0, high + 0.79]], 12, BRONZE);
      w.tube([[x - niche, high + 0.83, z], [x + niche, high + 0.83, z]], 0.028, 5, WOOD);
      // Two low doors stand open to the court.
      for (const s of [-1, 1]) {
        const at = x + s * 0.97;
        for (let i = 0; i < 6; i++) w.block([at - 0.025, at + 0.025], [GROUND + 0.05, GROUND + 1.35 - 0.02 * i], [z + 0.32 + i * 0.158, z + 0.47 + i * 0.158], DOOR, "u");
      }
    });
    for (const s of [-1, 1]) w.stopBox([x + s * 0.97 - 0.03, x + s * 0.97 + 0.03], [GROUND, GROUND + 1.35], [z, z + 1.27], "u");
  }

  /** A garden wall along X under round tiles. The side toward the balcony has green niches, and flowers hang over it. */
  private gardenWall(x0: number, x1: number, z: number, seed: number): void {
    const { p, w } = this;
    const { high, thick } = WALL;
    w.block([x0, x1], [0, high], [z - thick / 2, z + thick / 2], LIME, "ut");
    w.stop([[x0, high, z - thick / 2 - 0.05], [x1, high, z - thick / 2 - 0.05], [x1, high + 0.26, z], [x0, high + 0.26, z]]);
    w.stop([[x0, high, z + thick / 2 + 0.05], [x1, high, z + thick / 2 + 0.05], [x1, high + 0.26, z], [x0, high + 0.26, z]]);
    const piers = spread(x0 + 0.3, x1 - 0.3, 4.2);
    for (const [face, sign] of [[this.back(z - thick / 2), -1], [this.front(z + thick / 2), 1]] as const) {
      for (const px of piers) {
        const u = px * sign;
        w.soft(() => {
          face.box(u - 0.27, u + 0.27, 0, high + 0.02, 0, 0.07, LIME, "bu");
          face.box(u - 0.31, u + 0.31, 0, 0.42, 0, 0.1, STONE, "bu");
        });
        face.tiles(u - 0.15, u + 0.15, 1.32, 1.62, 0.082, TILES);
      }
      if (sign > 0) continue;
      for (let i = 1; i < piers.length; i++) {
        const m = ((piers[i - 1] + piers[i]) / 2) * sign;
        for (const c of piers[i] - piers[i - 1] > 3 ? [m - 0.85, m + 0.85] : [m]) {
          const hole: Hole = { u0: c - 0.42, u1: c + 0.42, y0: 0.95, y1: 1.35, rise: 0.3, steps: 6 };
          w.soft(() => {
            face.fill(hole, 0.004, { part: PART.leaves, color: p.pick(GREENS), seed: this.rnd(), open: 0.45, wide: 42 }, (u, y) => [(u - hole.u0) / 0.84, 0.25 + (y - hole.y0) / 1.6]);
            face.fill(hole, 0.002, { part: PART.plain, color: new Color(0.012, 0.016, 0.01) });
            for (const u of spread(hole.u0, hole.u1, 0.17).slice(1, -1)) w.wire(face.at(u, hole.y0, 0.025), face.at(u, hole.y1 + 0.27 - Math.abs(u - c) * 0.35, 0.025), 0.008, IRON);
          });
          face.band(hole, 0.08, 0, 0.035, STONE, true);
        }
        if ((i + seed) % 2) p.garden.overhang(face, m + 0.8, high + 0.24, 1.4, 0.85, 30);
      }
    }
    const cap: Paint = { part: PART.clay, color: new Color(1, 0.92, 0.84), use: 1, seed: this.rnd() };
    w.soft(() => {
      const count = Math.round((x1 - x0) / 0.24);
      for (const s of [-1, 1]) {
        w.poly([[x0, high + 0.17, z], [x1, high + 0.17, z], [x1, high, z + s * (thick / 2 + 0.07)], [x0, high, z + s * (thick / 2 + 0.07)]], [0, 0.8, s * 0.6], cap, [[0, 0.6], [count, 0.6], [count, 0], [0, 0]]);
        const up = unit([0, 1, s * 0.63]);
        const low = z + s * (thick / 2 + 0.08);
        for (let i = 0; i < count; i++) {
          const px = x0 + ((i + 0.5) * (x1 - x0)) / count;
          w.barrel([px, high, low], [px, high + 0.17, z], up, 0.1, 0.1, 3, cap, { column: i + 40, from: 0, to: 0.7 });
        }
        w.poly([[x0, high, low], [x1, high, low], [x1, high + up[1] * 0.1, low + up[2] * 0.1], [x0, high + up[1] * 0.1, low + up[2] * 0.1]], [0, 0.2, s], { ...MOUTHS, seed: cap.seed }, [[40, 0], [40 + count, 0], [40 + count, 1], [40, 1]]);
      }
    });
    p.ridge([x0, high + 0.15, z], [x1, high + 0.15, z]);
  }

  private walls(): void {
    const { w } = this;
    this.gardenWall(X0 + 0.5, AXIS.x - 1.95, WALL.z, 0);
    this.gardenWall(AXIS.x + 1.95, PORCH.x[0], WALL.z, 1);
    // The yard behind the garden house ends at the street with a wall and a wooden gate.
    this.gardenWall(X0 + 0.5, -73.4, Z1 - 0.5, 1);
    this.gardenWall(-70.2, HIGHEST.x[0], Z1 - 0.5, 1);
    const face = this.front(Z1 - 0.5);
    face.box(-73.4, -70.2, 0.1, 2.2, -0.05, 0.05, { ...DOOR, seed: 0.3 }, "");
    w.soft(() => {
      for (const u of spread(-73.4, -70.2, 0.2)) for (const o of [-0.052, 0.052]) w.wire(face.at(u, 0.1, o), face.at(u, 2.2, o), 0.008, GAP);
      for (const y of [0.5, 1.7]) face.box(-73.4, -70.2, y, y + 0.1, -0.07, 0.07, DOOR, "");
    });
  }

  /** What lies before the wall toward the balcony, beside the road, and behind the walls on the right. */
  private garden(): void {
    const { p } = this;
    const { garden } = p;
    const y = 0.1;
    for (const { x, z, tall } of CYPRESSES) garden.cypress([x, y, z], tall);
    for (const [x, z, r] of [[-35.2, 54.7, 0.8], [-38.6, 55.1, 0.65], [-53.6, 54.8, 0.75], [-64.4, 55, 0.85], [-68.4, 54.6, 0.7], [-21.7, 61.4, 0.7], [-21.5, 68, 0.6], [-21.6, 76.2, 0.75], [-74.6, 55, 0.7], [-27.4, 55, 0.7]] as const) garden.agave([x, y, z], r, 22);
    for (const [x, z, r, tall] of [[-36.8, 54.6, 0.3, 0.55], [-37.5, 55.3, 0.22, 0.4], [-55.4, 55.2, 0.32, 0.6], [-66.6, 55.2, 0.24, 2.4], [-66, 54.8, 0.2, 1.7], [-29.6, 55.2, 0.26, 0.5], [-21.5, 73.4, 0.28, 0.5]] as const) garden.cactus([x, y, z], r, tall);
    for (const [x, z, r] of [[-36.2, 55.4, 0.42], [-54.5, 54.5, 0.5], [-65.3, 54.4, 0.4], [-39.7, 54.5, 0.35], [-61.7, 54.7, 0.45], [-21.4, 74.6, 0.35], [-73.4, 54.5, 0.4]] as const) garden.rock([x, y, z], r, (Math.abs(x * 0.37) % 1) * 0.9);
    garden.bed([-41, -31], [54.2, 55.4], y, 14, ["sage", "lavender", "green"]);
    garden.bed([-76, -51.5], [54.2, 55.4], y, 26, ["sage", "lavender", "green"]);
    garden.bed([-22.4, -21], [67, 82.2], y, 18, ["sage", "lavender", "bloom"]);
    garden.bed([-22.4, -21], [57, 62.6], y, 7, ["sage", "lavender"]);
    // The kitchen garden behind the wall on the right.
    garden.bed([-76.2, -58.6], [58, 59.8], y, 30, ["green", "sage", "bloom", "lavender"]);
    for (const tree of ORANGES) if (tree.x < STEP.x[1]) garden.tree([tree.x, tree.y, tree.z], tree.tall, tree.fruit);
    garden.pot([-76.4, GROUND, 82], 0.3, 0.5, "tree");
    garden.pot([-68.3, GROUND, 82], 0.28, 0.44, "agave");
  }

  /** Paved ways and planted ground, side by side, so that no two floors fight for the same pixel. */
  private ground(): void {
    const { w } = this;
    const paved: [P2, P2, Paint][] = [
      [[STEP.x[1], ROAD.x[0]], [WALL.z, BACK.z[0]], PATIO],
      [[-54.6, -48.9], [59.3, 62.1], SOIL],
      [[-43.9, -39.7], [59.3, 62.1], SOIL],
      [[-54.6, -49.9], [67.6, 69.1], SOIL],
      [[-42.9, -38.9], [67.6, 69.1], SOIL],
      [ROAD.x, [PASSAGE.z - PASSAGE.half, PASSAGE.z + PASSAGE.half], PATIO],
      [[ROAD.x[1], X1], [PASSAGE.z - 1.7, PASSAGE.z + 1.7], PATIO],
      [[AXIS.x - 1.5, X1], [Z0 + 2.7, WALL.z - 0.3], PAVING],
      [[AXIS.x - 1, AXIS.x + 1], [WALL.z - 0.3, WALL.z], PATIO],
      [[X0, X1], [ROAD.z[1], Z1], PAVING],
      [[X0, HIGHEST.x[0]], [GARDEN_HOUSE.z[1], Z1], PAVING],
      [[KITCHEN.x[1], STEP.x[1]], [60.1, GARDEN_HOUSE.z[0]], PAVING],
    ];
    const cuts = (all: number[]): number[] => [...new Set(all)].sort((a, b) => a - b);
    const xs = cuts([X0, X1, ...paved.flatMap(([x]) => x)]);
    const zs = cuts([Z0 + 0.12, Z1, ...paved.flatMap(([, z]) => z)]);
    for (let j = 1; j < zs.length; j++) {
      let from = 0;
      const paintAt = (i: number): Paint => {
        const [mx, mz] = [(xs[i - 1] + xs[i]) / 2, (zs[j - 1] + zs[j]) / 2];
        return paved.filter(([x, z]) => mx > x[0] && mx < x[1] && mz > z[0] && mz < z[1]).at(-1)?.[2] ?? EARTH;
      };
      for (let i = 1; i < xs.length; i++)
        if (i === xs.length - 1 || paintAt(i + 1) !== paintAt(i)) {
          w.floor([xs[from], xs[i]], [zs[j - 1], zs[j]], GROUND, paintAt(i), 0.32);
          from = i;
        }
    }
    // Light from below would shine through the hair cracks where the corner of one piece meets the side of another.
    w.soft(() => w.floor([X0, X1], [Z0 + 0.12, Z1], GROUND - 0.05, EARTH));
    // Its edge toward the pavement.
    this.left(X1).rect(-Z1, -Z0, 0, GROUND, 0, STONE);
    this.front(Z1).rect(X0, X1, 0, GROUND, 0, STONE);
  }

  // ------------------------------------------------------------------ things on the terraces

  /** The edge of a terrace: a soft wall under a cap of clay, with painted tiles in it. The wall below goes on into it. */
  private parapet(face: Face, u0: number, u1: number, y: number, high: number, paint = LIME): void {
    const thick = 0.22;
    face.box(u0, u1, y, y + high, -thick, 0, paint, "ut");
    const count = Math.max(1, Math.round((u1 - u0) / 0.3));
    face.box(u0 - 0.03, u1 + 0.03, y + high, y + high + 0.05, -thick - 0.04, 0.045, { part: PART.clay, color: new Color(1, 0.92, 0.84), use: 1, seed: this.rnd() }, "", [[0, 0.05], [count, 0.05], [count, 0.9], [0, 0.9]]);
    const places = spread(u0, u1, 1.6);
    for (let i = 1; i < places.length; i++) {
      const m = (places[i - 1] + places[i]) / 2;
      face.tiles(m - 0.3, m + 0.3, y + high * 0.5 - 0.15, y + high * 0.5 + 0.15, 0.016, i % 2 ? TILES : ARCS);
    }
  }

  /** Beams on round posts over a terrace, with a bougainvillea on them. `thick` is how much of it there is. */
  private pergola(x: P2, z: P2, y: number, high: number, thick: number): void {
    const { w, p, rnd } = this;
    const [x0, x1, z0, z1] = [x[0], x[1], z[0], z[1]];
    for (const px of spread(x0, x1, 2.7))
      for (const pz of [z0, z1]) {
        w.soft(() => w.lathe(px, pz, [[0.17, y], [0.17, y + 0.08], [0.125, y + 0.12], [0.12, y + high - 0.16], [0.16, y + high - 0.1], [0.16, y + high]], 9, LIME));
        w.stopBox([px - 0.11, px + 0.11], [y, y + high], [pz - 0.11, pz + 0.11], "ut");
      }
    for (const pz of [z0, z1]) w.block([x0 - 0.35, x1 + 0.35], [y + high, y + high + 0.16], [pz - 0.07, pz + 0.07], WOOD);
    for (const px of spread(x0 - 0.2, x1 + 0.2, 0.6)) w.block([px - 0.04, px + 0.04], [y + high + 0.16, y + high + 0.28], [z0 - 0.4, z1 + 0.3], WOOD);
    for (let i = 0; i < (x1 - x0) * 14 * thick; i++) {
      const px = x0 + rnd() ** 1.6 * (x1 - x0);
      w.tuft([px, y + high + 0.1 + rnd() * 0.28, z0 - 0.3 + rnd() * (z1 - z0 + 0.5)], 0.17 + rnd() * 0.16, 0.3, p.pick(rnd() < 0.56 ? BLOOMS : GREENS), rnd(), 2);
    }
    const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
    p.body([cx, y + high - 0.35, cz], 1.4, 0.6);
    p.lamp([cx, y + high - 0.6, cz], 16, 4.8);
  }

  private table(x: number, z: number, y: number): void {
    const { w } = this;
    w.soft(() => {
      w.lathe(x, z, [[0.22, y], [0.05, y + 0.06], [0.05, y + 0.66], [0.46, y + 0.7], [0.46, y + 0.74]], 14, IRON);
      w.poly(Array.from({ length: 14 }, (_, i): P3 => [x + Math.cos((i / 14) * -6.2832) * 0.46, y + 0.742, z + Math.sin((i / 14) * -6.2832) * 0.46]), [0, 1, 0], TILES, Array.from({ length: 14 }, (_, i): P2 => [Math.cos((i / 14) * -6.2832) * 2.5 + 0.5, Math.sin((i / 14) * -6.2832) * 2.5 + 0.5]));
      for (const a of [0.6, 2.7, 4.8]) {
        const [cx, cz] = [x + Math.cos(a) * 0.85, z + Math.sin(a) * 0.85];
        w.lathe(cx, cz, [[0.2, y + 0.42], [0.21, y + 0.45], [0.2, y + 0.48], [0, y + 0.485]], 9, WOOD);
        for (const k of [0.5, 2.6, 4.7]) w.tube([[cx + Math.cos(k) * 0.2, y, cz + Math.sin(k) * 0.2], [cx + Math.cos(k) * 0.12, y + 0.43, cz + Math.sin(k) * 0.12]], 0.014, 3, IRON);
      }
    });
    w.stopBox([x - 0.36, x + 0.36], [y, y + 0.75], [z - 0.36, z + 0.36], "u");
    for (const a of [0.6, 2.7, 4.8]) w.stopBox([x + Math.cos(a) * 0.85 - 0.17, x + Math.cos(a) * 0.85 + 0.17], [y, y + 0.49], [z + Math.sin(a) * 0.85 - 0.17, z + Math.sin(a) * 0.85 + 0.17], "u");
  }

  /** A seat of masonry with tiles on its front, and cushions on a terrace. */
  private bench(x: P2, z: P2, y: number, cushions = true): void {
    const { w } = this;
    w.block(x, [y, y + 0.4], z, LIME, "u");
    const alongX = x[1] - x[0] > z[1] - z[0];
    if (alongX) this.back(z[0]).tiles(-x[1] + 0.05, -x[0] - 0.05, y + 0.06, y + 0.36, 0.014, ARCS);
    else this.left(x[1]).tiles(-z[1] + 0.05, -z[0] - 0.05, y + 0.06, y + 0.36, 0.014, ARCS);
    w.soft(() => {
      w.block(grown(x, 0.02), [y + 0.4, y + 0.45], grown(z, 0.02), STONE, "u");
      if (!cushions) return;
      const cloth = ["#c9793a", "#b4472f", "#3f7f7a"].map((c): Paint => ({ part: PART.plain, color: new Color(c) }));
      w.block(grown(x, -0.04), [y + 0.45, y + 0.56], grown(z, -0.05), { part: PART.plain, color: new Color("#d9c9ae") }, "u");
      for (const [i, px] of spread(x[0] + 0.3, x[1] - 0.3, 0.6).entries()) w.block([px - 0.2, px + 0.2], [y + 0.56, y + 0.9], [z[1] - 0.2, z[1] - 0.06], cloth[i % 3], "u");
    });
  }
}

/** The dark between two boards. */
const GAP: Paint = { part: PART.plain, color: new Color(0.012, 0.007, 0.005) };
const EARTH: Paint = { part: PART.earth, color: new Color("#a98a62") };
/** Dug and watered, in the beds of the patio. */
const SOIL: Paint = { part: PART.earth, color: new Color("#6a4a31") };
