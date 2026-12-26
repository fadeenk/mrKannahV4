import { Color } from "three";
import { sideBySide, type Layer } from "./floor.ts";
import { GLOW, type Home } from "./home-builder.ts";
import { STREET_Y } from "./layout.ts";
import type { PlantWriter, TreeKind } from "./plants.ts";
import { GARAGE, onSite, type Lot } from "./quarter-lots.ts";
import type { Rect, Site } from "./quarter-site.ts";
import { ink, inPane, PANE, PATTERN, SURFACE, type Ink } from "./quarter-writer.ts";
import { random } from "./random.ts";
import { GRID } from "./traffic-roads.ts";

/** What lies and stands around a house: gravel, walls, the drive, a pool, chairs, bins, and what grows there. */

const colors = (...hex: string[]): Color[] => hex.map((c) => new Color(c));
/** Gravel of the desert, each with the tone of the beds in it. */
const GRAVELS = [colors("#c4a582", "#9b6a50"), colors("#b08468", "#d3c0a4"), colors("#aaa093", "#b98f6e"), colors("#cdb798", "#8f8578"), colors("#a9785c", "#c9ad8c")];
const WALLS = colors("#bda58a", "#ab917a", "#c9b9a4", "#b08d74");
const CONCRETE = colors("#c9beb0", "#bdb1a2", "#d0c3b0");
const PAVERS = colors("#c2a284", "#b98d74", "#cbb79c");
const LAWN = colors("#6f8a42", "#7b9148");
const CLOTH = colors("#e9e4d8", "#2f7f86", "#d9683c", "#e3b341", "#4a6f9c", "#b23a3a");
const BINS = colors("#35503f", "#2d5284", "#4a4c4d");
const STEEL = new Color("#8f9290");
const DARK = new Color("#33302d");
const WOOD = new Color("#8a6142");
const IRON = new Color("#3a3431");

/** What wins where two things lie on the same ground. */
const RANK = { yard: 0, lawn: 1, path: 2, deck: 3, pool: 4 } as const;
/** Metres of the yard over the street, and how far it stands out from the ground under it in depth. */
const FLOOR = { up: 0.04, lift: 100 } as const;

export type Growing = {
  palm: (x: number, z: number, high: number, kind: "fan" | "stout" | "date", lot: Lot, lit?: number) => void;
  tree: (x: number, z: number, high: number, kind: TreeKind, lot: Lot, lit?: number) => void;
  cypress: (x: number, z: number, high: number, lot: Lot) => void;
};

/** One more number from 0 to 1 for a lot, apart from the row of numbers that its house draws. */
const luck = (what: number, seed: number): number => random(what * 7919 + Math.floor(seed * 1e6))();

export class Yard {
  private readonly from = GARAGE.from;
  private readonly half: number;
  private readonly floor: { rank: number; layer: Layer<{ ink: Ink; origin: readonly [number, number] }> }[] = [];
  private readonly gravel: readonly Color[];

  private readonly site: Site;
  private readonly home: Home;
  private readonly plants: PlantWriter;
  private readonly grow: Growing;
  private readonly rnd: () => number;

  constructor(site: Site, home: Home, plants: PlantWriter, grow: Growing, rnd: () => number) {
    this.site = site;
    this.home = home;
    this.plants = plants;
    this.grow = grow;
    this.rnd = rnd;
    this.half = site.lot.wide / 2;
    this.gravel = this.pick(GRAVELS);
  }

  private pick<T>(from: readonly T[]): T {
    return from[Math.floor(this.rnd() * from.length)];
  }

  private solid(color: Color, code: number = PATTERN.smooth): Ink {
    return ink(SURFACE.plain, color, { code, seed: this.site.lot.seed });
  }

  /** A flat patch on the ground. */
  private lay(rect: Rect, rank: number, color: Color, code: number, pane: Ink["pane"] = [0, 0, 0, 0]): void {
    this.floor.push({ rank, layer: { rect, paint: { ink: ink(SURFACE.plain, color, { code, lift: FLOOR.lift, pane, seed: this.site.lot.seed }), origin: [0, 0] } } });
  }

  /** All patches as one surface, none on another. */
  private spread(): void {
    const layers = [...this.floor].sort((a, b) => a.rank - b.rank).map(({ layer }) => layer);
    for (const { rect: { u, v }, paint: { ink: paint, origin: [ou, ov] } } of sideBySide(layers)) {
      const y = FLOOR.up;
      this.site.face([u[0], y, v[0], u[1], y, v[0], u[1], y, v[1], u[0], y, v[1]], [0, 1, 0], paint, [u[0] - ou, v[0] - ov, u[1] - ou, v[0] - ov, u[1] - ou, v[1] - ov, u[0] - ou, v[1] - ov]);
    }
  }

  build(): void {
    const { site } = this;
    const { level } = site;
    this.walls();
    if (level < 3) {
      this.ground();
      this.front();
      this.back();
    }
    this.pool();
    this.spread();
    this.green();
  }

  private walls(): void {
    const { site, half, from } = this;
    const { lot, level } = site;
    if (level === 3 && lot.far > 250) return;
    const color = this.home.fence ?? WALLS[Math.floor(lot.x + lot.z * 3 + 4000) % WALLS.length];
    const block = this.solid(color, PATTERN.block);
    const cap = this.solid(color.clone().multiplyScalar(1.22));
    const t = 0.1;
    /** The cap reaches this far over the wall. */
    const o = 0.035;
    const run = (rect: Rect, high: number): void => {
      site.box(rect, [0, high], block, cap);
      if (level !== 1) return;
      site.box({ u: [rect.u[0] - o, rect.u[1] + o], v: [rect.v[0] - o, rect.v[1] + o] }, [high, high + 0.07], cap, cap);
    };
    /** The wall on a border of the lot. Beside the motel and the court it stands on our own ground alone. */
    const border = (at: number, beyond: readonly [x: number, z: number]): [number, number] => {
      if (!onSite(...beyond)) return [at - t, at + t];
      return at > 0 ? [at - 2 * t - o, at - o] : [at + o, at + 2 * t + o];
    };
    // Each lot has the wall on the side of +X, so that two neighbours share one. The first of a row has both.
    const side = lot.mirror ? -1 : 1;
    const start = this.home.door.v + 1.2;
    if (level < 3) {
      const beside = (u: number): [number, number] => border(u, site.at(u * 1.1, lot.deep / 2));
      run({ u: beside(side * half), v: [start, lot.deep - t] }, 1.8);
      if (lot.first) run({ u: beside(-side * half), v: [start, lot.deep - t] }, 1.8);
    }
    if (lot.into === 1 || lot.last) {
      const end = (u: number): number => (onSite(...site.at(u * 1.1, lot.deep - 1)) ? u - Math.sign(u) * o : u);
      run({ u: [end(-half), end(half)], v: border(lot.deep, site.at(0, lot.deep + 1)) }, 1.8);
    }
    if (level !== 1) return;
    // From the house to the wall beside it: a piece of wall on one side, a gate of planks on the other.
    run({ u: [7.9, half - t], v: [from + 4, from + 4.18] }, 1.75);
    site.box({ u: [-half + t, -7.95], v: [from + 2.2, from + 2.27] }, [0.08, 1.72], this.solid(this.rnd() < 0.6 ? WOOD : IRON, PATTERN.planks));
  }

  private ground(): void {
    const { site, half, home, rnd, gravel, from } = this;
    const { lot } = site;
    const second = this.pick(GRAVELS);
    const split = home.door.v + 1.4;
    this.lay({ u: [-half, half], v: [0, split] }, RANK.yard, gravel[0], PATTERN.gravel, inPane(gravel[1], 0.9));
    this.lay({ u: [-half, half], v: [split, lot.deep] }, RANK.yard, second[0], PATTERN.gravel, inPane(second[1], 0.55));
    // The drive meets the kerb over the walk.
    const concrete = this.pick(CONCRETE);
    const { off } = GARAGE;
    const end = home.drive ?? from;
    this.lay({ u: [-off - 2.8, -off + 2.8], v: [-GRID.walk + 0.02, end] }, RANK.path, concrete, PATTERN.concrete);
    if (site.level === 1)
      for (const s of [-1, 1]) {
        // The kerb slopes down to the drive on both sides.
        const wing = ink(SURFACE.plain, concrete, { lift: FLOOR.lift, seed: lot.seed });
        const [a, b, y] = [-off + s * 2.8, -off + s * 3.7, FLOOR.up];
        site.face([a, y, -GRID.walk + 0.02, b, y, -GRID.walk + 0.02, a, y, -GRID.walk + 0.75], [0, 1, 0], wing, [0, 0, 0.9, 0, 0, 0.7]);
      }
    for (const { rect, color, code } of home.floors) this.lay(rect, RANK.deck, color, code);
    const { u, v } = home.door;
    if (rnd() < 0.55) this.lay({ u: [u - 0.62, u + 0.62], v: [0.05, v - 0.1] }, RANK.path, this.pick(CONCRETE), PATTERN.stepping, inPane(gravel[0]));
    else {
      this.lay({ u: [-off + 2.8, u + 0.6], v: [from - 1.6, from - 0.4] }, RANK.path, concrete, PATTERN.concrete);
      this.lay({ u: [u - 0.6, u + 0.6], v: [from - 0.4, v] }, RANK.path, concrete, PATTERN.concrete);
    }
    // The terrace.
    const paved = rnd() < 0.5;
    this.lay({ u: [home.patio - 3.2, home.patio + 3.4], v: [home.back, home.back + 3.3] }, RANK.path, paved ? this.pick(PAVERS) : concrete, paved ? PATTERN.pavers : PATTERN.concrete);
  }

  private front(): void {
    const { site, home, plants, rnd, half, from } = this;
    const { lot, level } = site;
    const [u0, u1] = [home.door.u + 1.2, half - 0.9];
    const v1 = home.door.v - 1.4;
    const place = (): [number, number] => site.at(u0 + rnd() * (u1 - u0), 0.8 + rnd() * (Math.min(v1, 6.6) - 0.8));
    // A lawn, cacti between agaves, or shrubs alone. The relatives have the garden of their large sister.
    const own: Partial<Record<Lot["kind"], number>> = { fifties: 0.1, desert: 0.4, patio: 0.8 };
    const style = own[lot.kind] ?? rnd();
    if (style < 0.22) {
      this.lay({ u: [u0 - 0.2, half - 0.3], v: [0.5, 5.4] }, RANK.lawn, this.pick(LAWN), PATTERN.lawn);
    } else if (style < 0.62) {
      const [cx, cz] = place();
      if (rnd() < 0.7) plants.column(cx, cz, 1.7 + rnd() * 2.1, level);
      for (let k = 0; k < 3; k++) plants.agave(...place(), 0.55 + rnd() * 0.35, level);
      const [bx, bz] = place();
      if (level === 1) for (const [dx, dz, r] of [[0, 0, 0.3], [0.62, 0.2, 0.22], [0.2, 0.62, 0.25]]) plants.barrel(bx + dx, bz + dz, r);
    }
    if (style >= 0.22) for (let k = 0; k < (level === 1 ? 4 : 1); k++) plants.rock(...place(), 0.22 + rnd() * 0.42);
    // Shrubs under the windows.
    for (let u = 2.4; u < 7.6; u += level === 1 ? 1.15 : 2.4) if (rnd() < 0.72) plants.shrub(...site.at(u + rnd() * 0.4, v1 + 0.5 + rnd() * 0.3), 0.36 + rnd() * 0.26, level);
    if (level !== 1) return;
    // The mailbox by the drive, and now and then a hoop over the garage.
    const pole = this.solid(rnd() < 0.5 ? WOOD : IRON);
    const u = -GARAGE.off + 3.3;
    site.box({ u: [u - 0.05, u + 0.05], v: [0.12, 0.22] }, [0, 1.05], pole, null);
    site.box({ u: [u - 0.12, u + 0.12], v: [-0.06, 0.4] }, [1.05, 1.32], this.solid(this.pick([DARK, STEEL, CLOTH[4], CLOTH[5]])));
    if (rnd() < 0.24) {
      const h = -GARAGE.off - 3.05;
      site.box({ u: [h - 0.06, h + 0.06], v: [3.2, 3.32] }, [0, 3.1], this.solid(DARK), null);
      site.box({ u: [h - 0.02, h + 1.1], v: [3.0, 3.06] }, [2.75, 3.5], this.solid(new Color("#e8e8e4")));
      site.box({ u: [h + 0.3, h + 0.8], v: [2.55, 3] }, [2.92, 2.96], this.solid(new Color("#d2562c")));
    }
    // Bins beside the garage.
    for (const [k, color] of BINS.entries()) {
      if (k === 2 && rnd() < 0.5) continue;
      const [bu, bv] = [-8.42, from + 0.4 + k * 0.7];
      site.box({ u: [bu - 0.27, bu + 0.27], v: [bv - 0.3, bv + 0.3] }, [0.06, 0.98], this.solid(color), null);
      site.box({ u: [bu - 0.31, bu + 0.31], v: [bv - 0.33, bv + 0.33] }, [0.98, 1.06], this.solid(color.clone().multiplyScalar(1.3)));
    }
    if (lot.kind !== "fifties") site.machine(8.42, 13.6, 0.1, 0.78, 0.85, STEEL, lot.seed);
  }

  private back(): void {
    const { site, home, rnd, half } = this;
    const { lot, level } = site;
    if (level !== 1) return;
    const { back, patio } = home;
    const { deep } = lot;
    // A table with chairs on the terrace, and a grill.
    const cloth = this.solid(this.pick(CLOTH));
    if (rnd() < 0.7) {
      const [tu, tv] = [patio + 1.4, back + 1.7];
      this.disc(tu, tv, 0.72, 0.62, 10, this.solid(new Color("#b9ad9b")));
      for (const [du, dv] of [[0.95, 0], [-0.95, 0], [0, 0.95], [0, -0.95]]) site.box({ u: [tu + du - 0.22, tu + du + 0.22], v: [tv + dv - 0.22, tv + dv + 0.22] }, [0, 0.48], cloth);
    }
    if (rnd() < 0.55) {
      site.box({ u: [patio - 2.9, patio - 1.9], v: [back + 0.4, back + 0.95] }, [0.1, 0.95], this.solid(DARK));
      site.box({ u: [patio - 2.75, patio - 2.05], v: [back + 0.42, back + 0.9] }, [0.95, 1.18], this.solid(STEEL));
    }
    const corner = half - 2.4;
    const dice = rnd();
    const far = patio > 0 ? -corner : corner;
    if (dice < 0.24) {
      // A trampoline.
      const [x, z] = site.at(far, deep - 3);
      site.out.drum(x, z, STREET_Y, STREET_Y + 0.8, 1.75, 1.75, 14, this.solid(new Color("#2c5f9e")), this.solid(new Color("#26282b")));
    } else if (dice < 0.5) {
      // A shed.
      const rect: Rect = { u: [far - 1.3, far + 1.3], v: [deep - 2.6, deep - 0.6] };
      site.box(rect, [0, 2], this.solid(new Color("#cbb594"), PATTERN.planks), null);
      site.hip(rect, 2, { tiles: new Color("#6f6a63"), fascia: new Color("#e6dcc8"), seed: lot.seed, pitch: 0.42, flatTiles: true }, 0.15);
    } else if (dice < 0.72) {
      // Raised beds.
      for (const k of [0, 1]) site.box({ u: [far - 1.1, far + 1.1], v: [deep - 3.4 + k * 1.6, deep - 2.5 + k * 1.6] }, [0, 0.42], this.solid(WOOD, PATTERN.planks), this.solid(LAWN[k], PATTERN.lawn));
    }
  }

  private disc(u: number, v: number, y: number, r: number, sides: number, paint: Ink): void {
    const [x, z] = this.site.at(u, v);
    this.site.out.drum(x, z, STREET_Y + y - 0.05, STREET_Y + y, r, r, sides, paint, paint);
    this.site.out.drum(x, z, STREET_Y, STREET_Y + y - 0.05, 0.05, 0.05, 4, paint);
  }

  /** A parasol: eight cloths on a pole. */
  private parasol(u: number, v: number, paint: Ink): void {
    const [x, z] = this.site.at(u, v);
    this.site.out.drum(x, z, STREET_Y, STREET_Y + 2.3, 0.03, 0.03, 4, this.solid(STEEL));
    this.site.out.drum(x, z, STREET_Y + 1.95, STREET_Y + 2.5, 1.45, 0.03, 8, paint);
  }

  /** A chair to lie on, its back raised toward `away`. */
  private lounger(u: number, v: number, paint: Ink): void {
    const { site } = this;
    site.box({ u: [u - 0.33, u + 0.33], v: [v - 0.55, v + 0.7] }, [0.22, 0.32], paint);
    site.face([u - 0.33, 0.32, v + 0.7, u + 0.33, 0.32, v + 0.7, u + 0.33, 0.82, v + 1.2, u - 0.33, 0.82, v + 1.2], [0, 0.7, -0.7], paint, [0, 0, 0.6, 0, 0.6, 0.7, 0, 0.7]);
  }

  private pool(): void {
    const { site, home, rnd } = this;
    const { lot, level } = site;
    const [dice, side, form, long] = [rnd(), rnd(), rnd(), rnd()];
    if (dice > 0.4 || lot.far > 250) return;
    const room = lot.deep - home.back;
    const [wide, deep] = [5.6 + long * 1.8, Math.min(3.7, room - 5.2)];
    if (deep < 2.4) return;
    const u = (side - 0.5) * 5;
    const v = lot.deep - 1.7 - deep / 2;
    const [night, hung] = [luck(33, lot.seed), luck(31, lot.seed)];
    const lit = night < 0.34;
    const edge = 0.36;
    if (level < 3) {
      const paved = this.pick(PAVERS);
      this.lay({ u: [u - wide / 2 - 1.5, u + wide / 2 + 1.5], v: [v - deep / 2 - 1.5, v + deep / 2 + 1] }, RANK.deck, paved, PATTERN.pavers);
    }
    // The picture of the water holds its stone edge too: 0 has straight sides, 1 the round form of a kidney.
    const paint = ink(SURFACE.water, new Color("#e3d8c5"), {
      code: lit ? 1 : 0,
      seed: lot.seed,
      lift: FLOOR.lift,
      pane: [(wide + edge * 2) / PANE, (deep + edge * 2) / PANE, form < 0.55 ? 0 : 1, 0],
    });
    const [w, d] = [wide / 2 + edge, deep / 2 + edge];
    this.floor.push({ rank: RANK.pool, layer: { rect: { u: [u - w, u + w], v: [v - d, v + d] }, paint: { ink: paint, origin: [u, v] } } });
    if (lit) site.lamp(u, v, 0, 0, { color: [0.1, 0.72, 0.8], power: 0.62, reach: 4.2, high: 0, halfX: wide / 2 - 0.4, halfZ: deep / 2 - 0.4 });
    if (level !== 1) return;
    const cloth = this.solid(this.pick(CLOTH));
    const at = u + (side < 0.5 ? 1 : -1) * 0.4;
    for (const du of [-0.55, 0.55]) this.lounger(at + du * 1.25, v - deep / 2 - 1.75, this.solid(new Color("#efe9dc")));
    if (rnd() < 0.75) this.parasol(at + 1.75, v - deep / 2 - 1, cloth);
    if (home.lit > 0 && hung < 0.3) this.strings(u, wide, v, deep);
  }

  /** Small lamps on strings from the terrace to poles behind the pool. */
  private strings(u: number, wide: number, v: number, deep: number): void {
    const { site, home } = this;
    const bulb = ink(SURFACE.lamp, new Color(1, 0.66, 0.3), { extra: 0.4 });
    const pole = this.solid(DARK);
    const [v0, v1] = [home.back + 2.9, v + deep / 2 + 0.7];
    const size = 0.055;
    for (const k of [-1, 0, 1]) {
      const [a, b] = [home.patio + k * 2, u + k * (wide / 2 + 0.8)];
      site.box({ u: [b - 0.04, b + 0.04], v: [v1 - 0.04, v1 + 0.04] }, [0, 2.9], pole, null);
      const count = Math.round(Math.hypot(b - a, v1 - v0) / 0.5);
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const [bu, bv, y] = [a + (b - a) * t, v0 + (v1 - v0) * t, 2.62 + t * 0.24 - 4 * t * (1 - t) * 0.42];
        site.box({ u: [bu - size, bu + size], v: [bv - size, bv + size] }, [y - size * 1.3, y + size], bulb);
      }
    }
    site.lamp((home.patio + u) / 2, (v0 + v1) / 2, 0, 0, { color: GLOW.soft, power: 0.72, reach: 4.6, high: 0.9, halfX: 2, halfZ: Math.max(0.5, (v1 - v0) / 2 - 1) });
  }

  private over(u: number, y: number, v: number): [x: number, y: number, z: number] {
    const [x, z] = this.site.at(u, v);
    return [x, y, z];
  }

  /** Palms, trees and shrubs. */
  private green(): void {
    const { site, home, rnd, half, plants, grow } = this;
    const { lot, level } = site;
    const { deep, far } = lot;
    if (level < 3) for (const { u, v, y, r } of home.blooms) plants.bloom(...this.over(u, y, v), r, level);
    const inFront = site.at(3.2 + rnd() * (half - 5), 1.8 + rnd() * 2);
    const behind = (side: number): [number, number] => site.at(side * (half - 1.7 - rnd() * 1.6), deep - 1 - rnd() * 0.8);
    const [first, second, third] = [rnd(), rnd(), rnd()];
    const lit = home.lit > 0 && rnd() < 0.4 ? 0.75 : 0;
    if (lot.kind === "patio" && first < 0.7) for (const u of [2.7, half - 1.2]) grow.cypress(...site.at(u, 2.2 + rnd()), 5 + rnd() * 2.4, lot);
    else if (lot.kind === "desert" && first < 0.7) grow.tree(...inFront, 4 + rnd() * 1.6, "verde", lot, lit);
    else if (lot.kind === "fifties" && first < 0.6) for (const u of [half - 1.4, half - 3.2]) grow.palm(...site.at(u, 2 + rnd() * 1.6), 7.5 + rnd() * 7, "fan", lot, lit);
    else if (first < 0.2) grow.palm(...inFront, 9 + rnd() * 9, "fan", lot, lit);
    else if (first < 0.28) grow.palm(...inFront, 6.5 + rnd() * 3.5, "stout", lot, lit);
    else if (first < 0.4) grow.palm(...inFront, 4 + rnd() * 3, "date", lot, lit);
    else if (first < 0.66) grow.tree(...inFront, 4 + rnd() * 1.9, rnd() < 0.6 ? "verde" : "mesquite", lot, lit);
    else if (first < 0.74) grow.tree(...inFront, 4.4 + rnd() * 2, "ash", lot);
    if (second < 0.3) {
      const [x, z] = behind(1);
      grow.palm(x, z, 11 + rnd() * 9.5, "fan", lot);
      if (rnd() < 0.55) grow.palm(x + 1.6 + rnd(), z - 0.4, 9 + rnd() * 9, "fan", lot);
    } else if (second < 0.36) grow.palm(...behind(1), 5 + rnd() * 3.5, "date", lot);
    else if (second < 0.62) grow.tree(...behind(1), 4.6 + rnd() * 2.4, second < 0.5 ? "sumac" : "mesquite", lot);
    if (third < 0.3) grow.tree(...behind(-1), 4.4 + rnd() * 2.6, third < 0.12 ? "ash" : "verde", lot);
    else if (third < 0.4) {
      const [x, z] = behind(-1);
      for (const k of [0, 1, 2]) grow.cypress(x + (lot.mirror ? -1 : 1) * k * 1.35, z, 5 + rnd() * 2.6, lot);
    }
    if (level === 3 || far > 160) return;
    for (let u = -half + 1; u < half - 0.8; u += level === 1 ? 1.5 : 3.4) if (rnd() < 0.5) plants.shrub(...site.at(u + rnd() * 0.5, deep - 0.62), 0.34 + rnd() * 0.3, level);
  }
}
