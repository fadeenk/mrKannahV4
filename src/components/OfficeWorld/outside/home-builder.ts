import { Color } from "three";
import { RAIL_EYE, STREET_Y } from "./layout.ts";
import { GARAGE } from "./quarter-lots.ts";
import { ink, LIT, PATTERN, SHAPE, SURFACE, type Ink } from "./quarter-writer.ts";
import type { OpeningLook, Rect, RoofLook, Side, Site } from "./quarter-site.ts";

/** What all houses are built with: their paints, windows, doors, garages, lamps and pipes. Each stands on a lot of its own axes, so that it can be mirrored and turned to its street. */

export const colors = (...hex: string[]): Color[] => hex.map((c) => new Color(c));
const STUCCO = colors("#e8d8bd", "#cfb592", "#bd9f7a", "#d3ab93", "#b9ada0", "#eee3d0", "#c99f7c", "#d9c49d");
const TILES = colors("#916c5e", "#9c664e", "#775b4d", "#6b645d", "#998065", "#875847", "#877066");
const TRIM = colors("#f3ebdc", "#8a7056", "#efe3cd", "#f3ebdc", "#a98d6d");
const DOORS = colors("#8a2c1f", "#2c6463", "#c98d2b", "#4a3022", "#3f6140", "#25507a", "#a2552a");
const GARAGES = colors("#efe7d9", "#dccfb8", "#8d7862", "#f4f0e8", "#6e5947");
export const COAT = new Color("#e4e0d7");
export const GRAVEL = new Color("#b5a893");
export const METAL = new Color("#a9aaa5");
export const WOOD = new Color("#7d5637");
export const DARK = new Color("#4a4038");
const PIPE = new Color("#8d8a84");
export const CONCRETE = new Color("#c2b8ab");
export const STONE = new Color("#a08a72");

/** Light of a room, a porch lamp and a garage lamp. */
export const GLOW = {
  warm: [1, 0.56, 0.22],
  soft: [1, 0.68, 0.38],
  cool: [0.72, 0.86, 1],
} as const;

/** No ridge comes nearer than nine metres under the eye at the rail, however high the balcony hangs. */
export const HIGHEST = Math.min(8.2, RAIL_EYE[1] - 9 - STREET_Y - 0.12);

/** Bands, planks and caps stand a few centimetres before their wall: too little for the depth of the picture. */
export const TRIM_LIFT = 60;

/** Half the width of a house. */
export const W = 7.9;
export const FRONT = GARAGE.from;
/** The garage's walls, and the middle of its door. */
export const GARAGE_WALLS = [-8, -2] as const;

export type Home = {
  /** Metres from the pavement to its back wall. */
  back: number;
  /** Where the front door opens, for the path to it. */
  door: { u: number; v: number };
  /** Middle of the glass door to the yard. */
  patio: number;
  high: number;
  /** Windows with light that a camera can see. */
  lit: number;
  /** Bushes in bloom that climb its walls or grow on its roof: place, metres over the street, and radius. */
  blooms: { u: number; v: number; y: number; r: number }[];
  /** Paved ground that belongs to the house. */
  floors: { rect: Rect; color: Color; code: number }[];
  /** Metres from the pavement to the end of the drive, when it goes on past the usual garage door. */
  drive?: number;
  /** Colour of the walls around its garden, when they follow the house. */
  fence?: Color;
};

/** Colours that a kind of house brings along. */
export type Palette = { wall?: Color; accent?: Color; tiles?: Color; fascia?: Color; trim?: Color; frontDoor?: Color; garageDoor?: Color };

export class Builder {
  readonly wall: Ink;
  readonly accent: Ink;
  readonly roof: RoofLook;
  readonly trim: Color;
  readonly frontDoor: Color;
  readonly garageDoor: Color;
  readonly someone: boolean;
  readonly porchOn: boolean;
  readonly near: boolean;
  readonly small: boolean;
  lit = 0;
  readonly blooms: Home["blooms"] = [];
  readonly floors: Home["floors"] = [];

  readonly site: Site;
  readonly rnd: () => number;

  constructor(site: Site, rnd: () => number, { wall, accent, tiles, fascia, trim, frontDoor, garageDoor }: Palette = {}) {
    this.site = site;
    this.rnd = rnd;
    const { lot, level } = site;
    this.near = level === 1;
    this.small = level < 3;
    const color = wall ?? STUCCO[lot.wall % STUCCO.length];
    const pick = <T>(from: readonly T[]): T => from[Math.floor(rnd() * from.length)];
    this.wall = ink(SURFACE.wall, color, { seed: lot.seed });
    // The second tone of the stucco is lighter on a dark house and darker on a pale one.
    const light = color.r * 0.3 + color.g * 0.6 + color.b * 0.1;
    this.accent = ink(SURFACE.wall, accent ?? color.clone().multiplyScalar(light > 0.5 ? 0.72 : 1.32), { seed: lot.seed });
    const [ownTrim, ownDoor, ownGarage, ownFascia] = [pick(TRIM), pick(DOORS), pick(GARAGES), rnd() < 0.55 ? new Color("#efe6d6") : new Color("#6b5444")];
    this.trim = trim ?? ownTrim;
    this.frontDoor = frontDoor ?? ownDoor;
    this.garageDoor = garageDoor ?? ownGarage;
    this.roof = { tiles: tiles ?? TILES[lot.roof % TILES.length], fascia: fascia ?? ownFascia, seed: lot.seed, pitch: 0.31 + rnd() * 0.05, flatTiles: rnd() < 0.3 };
    this.someone = rnd() < 0.63;
    this.porchOn = rnd() < 0.55;
  }

  /** Paint of a wall under a roof edge at this height. */
  under(top: number, wall = this.wall): Ink {
    return { ...wall, top };
  }

  /** `lift` is for thin things on a wall. */
  solid(color: Color, code: number = PATTERN.smooth, lift = 0): Ink {
    return ink(SURFACE.plain, color, { code, seed: this.site.lot.seed, lift });
  }

  /** Four walls under a roof edge. */
  walls(rect: Rect, y: readonly [number, number], wall = this.wall): void {
    this.site.box(rect, y, this.under(y[1], wall), null);
  }

  /** `main` marks the window of a room where somebody sits when anybody is at home. */
  window(side: Side, plane: number, middle: number, sill: number, wide: number, high: number, top: number, look: Partial<OpeningLook> = {}, main = false): void {
    const { rnd, someone, site } = this;
    const [dice, tone, cloth, seed] = [rnd(), rnd(), rnd(), rnd()];
    const on = someone && (main || dice < 0.24);
    const lit = !on ? LIT.dark : tone < 0.72 ? LIT.warm : tone < 0.87 ? LIT.cool : LIT.screen;
    const blind = cloth < 0.3 ? 0 : cloth < 0.68 ? 0.18 + cloth * 0.6 : 1;
    const shown = site.opening(side, plane, middle, sill, wide, high, { color: this.trim, cols: 2, blind, lit, seed, ...look }, top);
    if (!shown || !on) return;
    this.lit++;
    // Light falls out of the low windows on the ground before them.
    if (sill < 1.2 && site.lot.far < 130 && blind < 0.9) {
      const n = side === "front" || side === "left" ? -1 : 1;
      const isFront = side === "front" || side === "back";
      const color = lit === LIT.warm ? GLOW.soft : GLOW.cool;
      const power = lit === LIT.screen ? 0.12 : 0.34 * Math.min(1.6, wide / 1.8);
      site.lamp(isFront ? middle : plane + n * 0.3, isFront ? plane + n * 0.3 : middle, isFront ? 0 : n, isFront ? n : 0, { color, power, reach: 3.6, high: 0.5, halfX: isFront ? wide * 0.35 : 0, halfZ: isFront ? 0 : wide * 0.35 });
    }
  }

  frontDoorAt(plane: number, middle: number, top: number): void {
    const glass = this.rnd() < 0.5;
    this.site.opening("front", plane, middle, 0.06, 1.05, 2.15, { shape: glass ? SHAPE.doorWithGlass : SHAPE.door, color: this.frontDoor, band: 0.1, lit: this.someone ? LIT.warm : LIT.dark, seed: this.rnd() }, top);
  }

  /** A lamp beside a door. It is a small lantern near by, and only its light far away. */
  lantern(side: Side, plane: number, middle: number, y: number, power = 1): void {
    if (!this.porchOn) return;
    const n = side === "front" || side === "left" ? -1 : 1;
    const isFront = side === "front" || side === "back";
    const { site } = this;
    const at = (a: number, out: number): [number, number] => (isFront ? [a, plane + n * out] : [plane + n * out, a]);
    const size = site.level === 1 ? 0.09 : site.level === 2 ? 0.13 : 0.2;
    const [u, v] = at(middle, size + 0.05);
    const paint = ink(SURFACE.lamp, new Color(1, 0.62, 0.28), { extra: 0.55 });
    site.box({ u: [u - size, u + size], v: [v - size, v + size] }, [y - size * 1.5, y + size * 1.3], paint, this.solid(DARK));
    const [lu, lv] = at(middle, 0.2);
    site.lamp(lu, lv, isFront ? 0 : n, isFront ? n : 0, { color: GLOW.warm, power: 1.35 * power, reach: 6.2, high: 1 });
  }

  /** The garage with its door, before the house. `roof` says how it is closed above. */
  garage(back: number, high: number, roof: "hip" | "gable" | "none"): void {
    const { site, rnd } = this;
    const rect: Rect = { u: GARAGE_WALLS, v: [FRONT, back] };
    this.walls(rect, [0, high]);
    const wide = rnd() < 0.8 ? 4.9 : 5.3;
    site.opening("front", FRONT, -GARAGE.off, 0.02, wide, 2.2, { shape: rnd() < 0.45 ? SHAPE.garageWithGlass : SHAPE.garage, color: this.garageDoor, band: 0.14, cols: rnd() < 0.5 ? 4 : 8, rows: 4, seed: rnd() }, high);
    if (this.near) {
      const half = wide / 2 + 0.14;
      for (const u of [[GARAGE_WALLS[0], -GARAGE.off - half], [-GARAGE.off + half, GARAGE_WALLS[1]]] as const) site.box({ u, v: [FRONT - 0.03, FRONT] }, [0, 0.32], this.solid(STONE, PATTERN.stone, TRIM_LIFT), null);
    }
    if (roof === "hip") site.hip(rect, high, this.roof);
    if (roof === "gable") {
      const top = site.gable(rect, high, "v", this.roof, this.under(20), [true, false]);
      if (this.small) site.opening("front", FRONT, -GARAGE.off, high + 0.34, 0.75, Math.min(0.55, top - high - 0.75), { shape: SHAPE.vent, color: this.trim, band: 0.06 });
    }
    if (rnd() < 0.8) this.lantern("front", FRONT, -GARAGE.off + (rnd() < 0.5 ? 2.75 : -2.75), 1.95, 0.9);
  }

  post(u: number, v: number, high: number, size: number, paint: Ink): void {
    this.site.box({ u: [u - size / 2, u + size / 2], v: [v - size / 2, v + size / 2] }, [0, high], paint, null);
    if (this.near && size > 0.25) {
      const s = size / 2 + 0.05;
      this.site.box({ u: [u - s, u + s], v: [v - s, v + s] }, [0, 0.3], paint, paint);
    }
  }

  /** Pipes and vents that stand out of a slope or a flat roof. */
  pipes(places: readonly (readonly [u: number, v: number, y: number])[]): void {
    if (!this.small) return;
    for (const [u, v, y] of places) {
      const [size, high] = this.rnd() < 0.4 ? [0.2, 0.42] : [0.07, 0.55];
      this.site.box({ u: [u - size, u + size], v: [v - size, v + size] }, [y - 0.5, y + high], this.solid(size > 0.1 ? METAL : PIPE));
    }
  }

  /** The roof over the terrace behind the house: beams or a solid cover on posts. */
  patio(u: readonly [number, number], from: number, deep: number): void {
    if (!this.small) return;
    const { site } = this;
    const color = this.rnd() < 0.5 ? new Color("#e9dfcd") : WOOD;
    const slats = this.rnd() < 0.6;
    const y = 2.55;
    for (const pu of [u[0] + 0.15, u[1] - 0.15]) this.post(pu, from + deep - 0.15, y, 0.18, this.solid(color));
    site.slab({ u, v: [from + 0.02, from + deep] }, [y, y + 0.16], this.solid(color), this.solid(color, slats ? PATTERN.slats : PATTERN.smooth), this.solid(color, slats ? PATTERN.slats : PATTERN.planks, TRIM_LIFT));
  }

  done(back: number, door: Home["door"], patio: number, high: number): Home {
    return { back, door, patio, high, lit: this.lit, blooms: this.blooms, floors: this.floors };
  }
}
