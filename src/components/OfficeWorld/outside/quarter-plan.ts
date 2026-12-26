import { Color, type BufferGeometry, type DataTexture } from "three";
import { GLOW } from "./home-builder.ts";
import { buildHome } from "./homes.ts";
import { HOMES, LampMap, type Lamp } from "./lamp-map.ts";
import { beforeKey, beforeLake, STREET_Y } from "./layout.ts";
import { atOnce, type Pieces } from "./pieces.ts";
import { PlantWriter, type TreeKind } from "./plants.ts";
import { fromAir, isLow, levelAt, LOW, onSite, PLOT, quarterLots, type Level, type Lot, type Plot } from "./quarter-lots.ts";
import { Site, type Heights } from "./quarter-site.ts";
import { ink, QuarterWriter, SURFACE, type Drawing } from "./quarter-writer.ts";
import { random } from "./random.ts";
import { drawKerbs, islands, KERB, toIsland } from "./road-island.ts";
import { SIGN } from "./sign-plan.ts";
import { furnish } from "./street-furniture.ts";
import { GRID, LAST_STREET, STOP } from "./traffic-roads.ts";
import { Yard, type Growing } from "./yards.ts";

/**
 * The quiet quarter below the balcony, drawn from code: homes of six kinds with their yards, palms, streets.
 * It is arranged for the picture and matches no real place.
 */

/** The ground ends here, and the carpet of the far valley begins. The sky's sphere stands at 600 m. */
const GROUND = 545;
/** Where the far valley is painted on an upright band behind everything, and its pieces around. */
const CARPET = { radius: 588, pieces: 48 } as const;

/** Room for a part of the quarter; more fits too. */
const PART = { solid: { corners: 30_000, triangles: 16_000 }, plants: { corners: 40_000, triangles: 26_000 } } as const;

/** More numbers than one palm draws. Each starts its own row, so that none changes another. */
const PALM_NUMBERS = 64;

/** Metres on both sides of the welcome sign that stay free of plants. */
export const SIGN_FREE = 4;

export type Standing = { x0: number; x1: number; z0: number; z1: number; high: number; lit: number; far: number };
export type PalmKind = "fan" | "stout" | "date";
/** `lean` is how far its crown stands beside its foot, along X and Z. */
export type Palm = { x: number; z: number; high: number; kind: PalmKind; lean: readonly [number, number] };
/** `wide` is half the width of its crown, as far as it is known. */
export type Tree = { x: number; z: number; high: number; wide: number };
export type PlanOptions = {
  /** Where the welcome sign stands on the island. */
  signZ?: number;
  plot?: Plot;
  /** Draws only what stands on such ground, and nothing on the island. The default is everything. */
  shows?: (x0: number, x1: number, z0: number, z1: number) => boolean;
};
export type Quarter = {
  plan: QuarterPlan;
  solid: BufferGeometry;
  plants: BufferGeometry;
  triangles: number;
  /** Light of the lamps at the houses, from above. */
  homes: DataTexture;
};

export class QuarterPlan {
  /** What stands where, for the tests of the layout. */
  readonly houses: Standing[] = [];
  readonly palms: Palm[] = [];
  readonly trees: Tree[] = [];
  /** What grows on the island. */
  readonly beds: { x: number; z: number; wide: number }[] = [];
  private numbers = random(0);
  /** Numbers for what grows. Each lot and each road starts a row of its own, so that none moves the plants of another. */
  private readonly rnd = (): number => this.numbers();
  private readonly plants: PlantWriter;
  /** Lamps at the houses, pools and lit windows. */
  readonly lamps: Lamp[] = [];

  private readonly heights: Heights;
  private readonly signZ: number;
  private readonly plot: Plot;
  private readonly shows: PlanOptions["shows"];
  private readonly out: Drawing;

  constructor(heights: Heights, out: Drawing, plants: (rnd: () => number) => PlantWriter, { signZ = SIGN.z, plot = PLOT, shows }: PlanOptions = {}) {
    this.heights = heights;
    this.out = out;
    this.plants = plants(this.rnd);
    this.signZ = signZ;
    this.plot = plot;
    this.shows = shows;
  }

  house(lot: Lot): void {
    // Each house draws its own numbers, so that a change in one leaves the others alone.
    const rnd = random(Math.floor(lot.seed * 1e9) + 7);
    this.numbers = random(Math.floor(lot.seed * 1e9) + 4021);
    const site = new Site(this.out, lot, this.heights, this.lamps);
    const home = buildHome(site, rnd);
    const [x0, z0] = site.at(-8, 6);
    const [x1, z1] = site.at(8, home.back);
    this.houses.push({ x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1), high: home.high, lit: home.lit, far: lot.far });
    new Yard(site, home, this.plants, this.growing, rnd).build();
  }

  private readonly growing: Growing = {
    cypress: (x, z, high, lot) => this.cypress(x, z, high, lot.level),
    palm: (x, z, high, kind, lot, lit = 0) => this.palm(x, z, high, kind, lot.level, lit),
    tree: (x, z, high, kind, lot, lit = 0) => this.tree(x, z, high, kind, lot.level, lit),
  };

  private palm(x: number, z: number, tall: number, kind: PalmKind, level: Level, lit = 0): void {
    const { rnd, plants } = this;
    const high = isLow(x, z, 3) ? Math.min(tall, LOW.high - 1) : tall;
    const far = fromAir(x, x, z, z);
    const [way, much] = [rnd() * 6.283, rnd() ** 2 * (far < 25 ? 0.9 : 1.7) * Math.min(1, high / 14)];
    const lean = [Math.cos(way) * much, 0, Math.sin(way) * much] as const;
    if (beforeLake(x, z, 3) || beforeKey(x, z) || beforeKey(x + lean[0], z + lean[2])) return;
    this.palms.push({ x, z, high, kind, lean: [lean[0], lean[2]] });
    const own = Math.min(level, levelAt(far)) as Level;
    if (kind === "date") plants.datePalm(x, z, high, lean, own, lit);
    else plants.fanPalm(x, z, high, kind === "stout", lean, own, lit);
    if (lit > 0) this.footLamp(x + 0.5, z - 0.5);
    this.heights.raise(x - 1.2, x + 1.2, z - 1.2, z + 1.2, high * 0.5);
  }

  private tree(x: number, z: number, tall: number, kind: TreeKind, level: Level, lit = 0): void {
    if (beforeLake(x, z, 3)) return;
    const high = isLow(x, z, 2) ? Math.min(tall, LOW.high) : tall;
    this.trees.push({ x, z, high, wide: 0 });
    this.plants.tree(x, z, high, kind, level, lit);
    if (lit > 0) this.footLamp(x + 0.6, z - 0.6);
    const r = high * 0.3;
    this.heights.raise(x - r, x + r, z - r, z + r, high * 0.8);
  }

  private cypress(x: number, z: number, tall: number, level: Level): void {
    if (beforeLake(x, z, 3)) return;
    const high = isLow(x, z) ? Math.min(tall, LOW.high - 0.2) : tall;
    this.trees.push({ x, z, high, wide: 0.7 });
    this.plants.cypress(x, z, high, level);
  }

  /** A small lamp in the ground that shines up a trunk. */
  private footLamp(x: number, z: number): void {
    const paint = ink(SURFACE.lamp, new Color(1, 0.7, 0.4), { extra: 0.4 });
    this.out.box(x - 0.07, x + 0.07, STREET_Y, STREET_Y + 0.14, z - 0.07, z + 0.07, paint);
    this.lamps.push({ x, z, color: GLOW.soft, power: 0.8, reach: 2.8, high: 0.2 });
  }

  /** Palms along the road, lower than the balcony, so that they lead the eye and hide nothing. The camera of the show passes over them. */
  road(): void {
    const { rnd } = this;
    let place = 0;
    const end = GRID.z + LAST_STREET * GRID.dz - 10;
    const atJunction = (z: number): boolean => {
      const nearest = Math.round((z - GRID.z) / GRID.dz) * GRID.dz + GRID.z;
      return Math.abs(z - nearest) < GRID.street + STOP + 3;
    };
    for (let z = GRID.z + 26; z < end; z += 19.5) {
      if (atJunction(z)) continue;
      for (const side of [-1, 1]) {
        this.numbers = random(4021, PALM_NUMBERS * place++);
        const [x, high] = [GRID.x + side * (GRID.boulevard + GRID.walk + 1.2), 10.5 + rnd() * 4];
        if (onSite(x, z + side) || isLow(x, z + side) || this.shows?.(x, x, z, z) === false) continue;
        this.palm(x, z + side, high, "fan", 2);
      }
    }
  }

  /** Beds of low desert plants on the island, date palms far out, and nothing around the welcome sign. */
  island(): void {
    const { rnd, plants } = this;
    this.numbers = random(4022);
    const free = (x: number, z: number, wide: number): boolean => toIsland(x, z) < -KERB.wide - wide && Math.abs(z - this.signZ) > SIGN_FREE + wide;
    const put = (x: number, z: number, wide: number, draw: (x: number, z: number) => void): void => {
      if (!free(x, z, wide)) return;
      this.beds.push({ x, z, wide });
      draw(x, z);
    };
    for (const { z0, z1 } of islands())
      for (let z = z0 + 2.4; z < z1 - 1.2; z += 4.6 + rnd() * 1.6) {
        const level = levelAt(fromAir(GRID.x, GRID.x, z, z));
        const x = GRID.x + (rnd() - 0.5) * 2.6;
        // Round one rock grows an agave, a shrub on the other side, and barrels between them.
        const turn = rnd() * 6.283;
        const around = (a: number, r: number): [number, number] => [x + Math.cos(turn + a) * r, z + Math.sin(turn + a) * r * 1.3];
        put(x, z, 0.5, (px, pz) => plants.rock(px, pz, 0.26 + rnd() * 0.24));
        put(...around(0, 1), 0.6, (px, pz) => plants.agave(px, pz, 0.5 + rnd() * 0.22, level));
        put(...around(2.4, 1.1), 0.5, (px, pz) => plants.shrub(px, pz, 0.3 + rnd() * 0.2, level));
        if (level === 3) continue;
        if (rnd() < 0.6) put(...around(3.9, 0.9), 0.35, (px, pz) => plants.barrel(px, pz, 0.2 + rnd() * 0.1));
        if (rnd() < 0.5) put(...around(4.8, 1.7), 0.6, (px, pz) => plants.agave(px, pz, 0.42 + rnd() * 0.2, level));
      }
    for (const { z0, z1 } of islands().slice(1)) for (let z = z0 + 9; z < z1 - 6; z += 21) this.palm(GRID.x, z, 4.6 + rnd() * 1.6, "date", 2);
  }

  /** Trees before the places where cars leave the side streets, so that nobody sees them go. */
  private *screens(): Pieces<void> {
    const { rnd } = this;
    this.numbers = random(4023);
    for (let j = 1; j < LAST_STREET; j++) {
      yield;
      const z = GRID.z + j * GRID.dz - GRID.street - GRID.walk - 1.4;
      for (let k = 0; k < 10; k++)
        for (const x of [111 + k * 3.4, -125 - k * 3.4]) this.tree(x, z - (k % 2) * 0.9, 6 + rnd() * 1.6, (["sumac", "mesquite", "ash"] as const)[(k + j) % 3], 2);
    }
  }

  /** The ground, and the band behind everything on which the far valley is painted up to the horizon. */
  private land(): void {
    const { out } = this;
    const ground = ink(SURFACE.ground, new Color(0.1, 0.1, 0.1));
    const r = GROUND;
    // Smaller pieces keep the depth of the picture exact where flat things lie on the ground.
    const n = 12;
    for (let i = 0; i < n; i++)
      for (let k = 0; k < n; k++) {
        const [a, b, c, d] = [-r + (i / n) * 2 * r, -r + ((i + 1) / n) * 2 * r, -r + (k / n) * 2 * r, -r + ((k + 1) / n) * 2 * r];
        if (Math.hypot(Math.min(Math.abs(a), Math.abs(b)), Math.min(Math.abs(c), Math.abs(d))) > r) continue;
        out.face([a, STREET_Y, d, b, STREET_Y, d, b, STREET_Y, c, a, STREET_Y, c], [0, 1, 0], ground, [0, 0, 0, 0, 0, 0, 0, 0]);
      }
    const far = ink(SURFACE.carpet, new Color(0.1, 0.1, 0.1));
    const at = (i: number): [number, number] => {
      const a = (i / CARPET.pieces) * Math.PI * 2;
      return [Math.cos(a) * CARPET.radius, Math.sin(a) * CARPET.radius];
    };
    for (let i = 0; i < CARPET.pieces; i++) {
      const [[ax, az], [bx, bz]] = [at(i), at(i + 1)];
      // The material lifts the upper edge to the height of the eye: `cell` says which corners those are.
      out.face([ax, STREET_Y - 1, az, bx, STREET_Y - 1, bz, bx, 0, bz, ax, 0, az], [0, 1, 0], far, [0, 0, 0, 0, 0, 1, 0, 1]);
    }
  }

  /** Everything, with a stop after each lot and each other piece. */
  *draw(): Pieces<void> {
    const { shows } = this;
    for (const lot of quarterLots(this.plot)) {
      const { x, wide, z, deep, into } = lot;
      if (shows && !shows(x - wide / 2, x + wide / 2, Math.min(z, z + into * deep), Math.max(z, z + into * deep))) continue;
      this.house(lot);
      yield;
    }
    this.road();
    if (!shows) {
      yield;
      this.island();
      yield* this.screens();
    }
    yield;
    drawKerbs(this.out);
    furnish(this.out, this.plot);
    this.land();
  }
}

/** The quarter as geometry, a few milliseconds of work between two stops. `heights` learns what stands where. */
export function* quarterPieces(heights: Heights, options: PlanOptions = {}): Pieces<Quarter> {
  const isPart = Boolean(options.shows);
  const out = new QuarterWriter(isPart ? PART.solid : undefined);
  let plants!: PlantWriter;
  const plan = new QuarterPlan(heights, out, (rnd) => (plants = new PlantWriter(rnd, isPart ? PART.plants : undefined)), options);
  yield* plan.draw();
  yield;
  const homes = new LampMap(HOMES);
  for (const lamp of plan.lamps) homes.add(lamp);
  const lamps = homes.texture("lamps at the houses");
  yield;
  const solid = out.geometry();
  yield;
  return { plan, solid, plants: plants.geometry(), triangles: out.triangles + plants.triangles, homes: lamps };
}

/** The same without a stop. */
export const buildQuarter = (heights: Heights, options?: PlanOptions): Quarter => atOnce(quarterPieces(heights, options));
