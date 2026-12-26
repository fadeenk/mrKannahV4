import { Color } from "three";
import { Builder, COAT, colors, CONCRETE, DARK, FRONT, GLOW, HIGHEST, METAL, TRIM_LIFT, W, type Home } from "./home-builder.ts";
import { STREET_Y } from "./layout.ts";
import type { Rect, Side, Site } from "./quarter-site.ts";
import { ink, LIT, PATTERN, SHAPE, SURFACE, type Ink } from "./quarter-writer.ts";

/**
 * Small relatives of the three larger buildings: each kind in three sizes, of which a low lot takes the first two.
 * They keep to the footprint of all houses, so that the yards know where the drive, the gate and the terrace lie.
 */

type Rnd = () => number;
const BLACK = new Color("#201d1a");

/** Which of its sizes a house has. */
const sizeOf = (site: Site, rnd: Rnd): number => Math.floor(rnd() * (site.lot.low ? 2 : 3));

/* Modern desert: stucco in two tones, a pier of pale stone, bronze, wide glass under a slim roof */

const SAND = colors("#ecdfc9", "#dfcaa9", "#f1e8d8", "#d9bf9f");
const EARTH = colors("#bb7a54", "#ab704b", "#c48c64", "#9f6d50", "#b98a69");
const LIMESTONE = new Color("#d6bf9a");
const BRONZE = new Color("#43301f");
const CEDAR = new Color("#a86c40");
const SLAB = new Color("#cdc4b4");
const GLASS = new Color("#1c2b45");
const SEAT = colors("#e27f4c", "#efe8da");

export function desert(site: Site, rnd: Rnd): Home {
  const { lot, level } = site;
  const b = new Builder(site, rnd, { wall: SAND[lot.wall % SAND.length], accent: EARTH[lot.roof % EARTH.length], trim: BRONZE, frontDoor: CEDAR, garageDoor: rnd() < 0.6 ? CEDAR : BRONZE });
  const size = sizeOf(site, rnd);
  const [front, back] = [8.6, 19.2];
  const bronze = b.solid(BRONZE);
  const top = b.solid(SLAB, PATTERN.coat);
  const wood = b.solid(CEDAR, PATTERN.planks, TRIM_LIFT);
  const dark = { bronze: true, band: 0.04 } as const;
  /** A thin roof that floats over a dark band of glass, with wood under its eaves. */
  const slimRoof = (rect: Rect, y: number, ...slabs: readonly Rect[]): number => {
    for (const slab of slabs) {
      site.slab(slab, [y + 0.34, y + 0.54], bronze, top, b.solid(CEDAR, PATTERN.planks));
      site.raise(slab, y + 0.54);
    }
    const { u, v } = rect;
    site.box({ u: [u[0] + 0.12, u[1] - 0.12], v: [v[0] + 0.12, v[1] - 0.12] }, [y, y + 0.34], b.solid(BLACK), null);
    return y + 0.54;
  };

  // The garage and the bedrooms: a plain block in the darker tone.
  const block: Rect = { u: [-W - 0.1, -2], v: [FRONT, back] };
  const low = 2.85;
  const gravel = b.solid(SLAB, PATTERN.gravel);
  if (size === 2) site.box(block, [0, low - 0.15], b.accent, gravel);
  else {
    b.walls(block, [0, low], b.accent);
    site.parapet(block, low, b.accent, b.solid(BRONZE, PATTERN.smooth, TRIM_LIFT), gravel);
  }
  const wide = 4.9;
  site.opening("front", FRONT, -5, 0.02, wide, 2.2, { shape: SHAPE.garage, color: b.garageDoor, band: 0.08, cols: 1, rows: 6, seed: rnd() }, low);
  b.window("left", -W - 0.1, 12.2, 1.75, 2.6, 0.6, low, { ...dark, cols: 3 });
  b.window("left", -W - 0.1, 16.6, 0.9, 1.7, 1.5, low, dark, rnd() < 0.4);
  b.window("back", back, -5.2, 0.6, 2.6, 1.9, low, { ...dark, cols: 2 }, rnd() < 0.5);

  // The living room: glass from wall to wall.
  const hall: Rect = { u: [-2, W], v: [front, back] };
  const high = 3.05;
  b.walls(hall, [0, high]);
  const [eave, behind] = [front - (size === 1 ? 2.1 : 1.3), back + 2.4];
  let ridge = size === 2
    ? slimRoof(hall, high, { u: [1.4, W + 0.7], v: [eave, behind] }, { u: [-2.7, 1.4], v: [16.4, behind] })
    : slimRoof(hall, high, { u: [-2.7, W + 0.7], v: [eave, behind] });
  b.window("front", front, 4.9, 0.12, 5.2, 2.6, high, { ...dark, cols: 4 }, true);
  b.window("right", W, 12.4, 0.12, 2.6, 2.6, high, { ...dark, cols: 2 }, rnd() < 0.5);
  b.window("right", W, 16.8, 1.9, 2.8, 0.6, high, { ...dark, cols: 3 });
  b.window("back", back, 3.4, 0.08, 6.4, 2.6, high, { ...dark, shape: SHAPE.patio, cols: 5 }, true);
  b.window("back", back, -1, 0.9, 1.2, 1.5, high, dark);

  // The pier of stone goes through the roof and leads to the door.
  const stone = b.solid(LIMESTONE, PATTERN.ashlar);
  const tall = size === 2 ? Math.min(7.1, HIGHEST) : 4.3;
  site.box({ u: [-2.55, -1.65], v: [7, 12.2] }, [0, tall], stone, b.solid(LIMESTONE.clone().multiplyScalar(0.9)));
  site.opening("front", front, -0.75, 0.05, 1.2, 2.5, { shape: rnd() < 0.5 ? SHAPE.doorWithGlass : SHAPE.door, color: b.frontDoor, band: 0.06, lit: b.someone ? LIT.warm : LIT.dark, seed: rnd() }, high);
  if (b.small) {
    // Slats of wood between the door and the glass, and a post under the long eave.
    site.box({ u: [0.25, 1.75], v: [front - 0.1, front] }, [0.1, high - 0.1], wood, wood);
    for (const [u, v] of [[8.2, front - 1], [8.2, back + 2.1], [-1.2, back + 2.1]]) b.post(u, v, high + 0.34, 0.12, bronze);
    // Light under the eave.
    if (b.porchOn) {
      const paint = ink(SURFACE.lamp, new Color(1, 0.7, 0.4), { extra: 0.55 });
      site.box({ u: [-0.95, -0.55], v: [front - 0.75, front - 0.6] }, [high + 0.24, high + 0.33], paint, null);
      site.lamp(-0.75, front - 0.68, 0, 0, { color: GLOW.soft, power: 1, reach: 4.8, high: 0.7 });
    }
    b.pipes([[-6.8, 17.6, low - 0.4], [-3.4, 14.8, low - 0.4]]);
  }
  b.lantern("front", FRONT, -2.28, 1.9, 0.7);

  if (size === 0 && b.small) {
    // Panels for the sun, tilted a little, and the machine that they feed.
    for (const row of [0, 1]) for (let k = 0; k < 3; k++) {
      const [u, v] = [-7.5 + k * 1.75, 9 + row * 2.6];
      site.tilted({ u: [u, u + 1.62], v: [v, v + 2] }, [low - 0.3, low + 0.12], b.solid(GLASS, PATTERN.solar));
    }
    site.machine(-5, 16.4, low - 0.4, 1.1, 0.8, METAL, lot.seed);
  }
  if (size === 1) {
    // A terrace on the roof, under beams of wood.
    site.patch({ u: [-7.6, -2.6], v: [6.6, 14] }, low - 0.34, b.solid(CEDAR, PATTERN.planks, TRIM_LIFT));
    if (b.small) {
      for (const [u, v] of [[-7.4, 8], [-2.9, 8], [-7.4, 13.6], [-2.9, 13.6]]) site.box({ u: [u - 0.06, u + 0.06], v: [v - 0.06, v + 0.06] }, [low - 0.34, 4.86], bronze, null);
      pergola(b, { u: [-7.7, -2.6], v: [7.6, 14] }, 4.86, CEDAR);
      site.box({ u: [-7.3, -5.2], v: [12.6, 13.4] }, [low - 0.34, low + 0.12], b.solid(SEAT[1]), b.solid(SEAT[0]));
      planters(b, { u: [-7.5, -2.7], v: [6.35, 6.75] }, low - 0.34);
    }
  }
  if (size === 2) {
    // A second floor over the garage, with a deep balcony in its front.
    const rooms: Rect = { u: [-W, 1.4], v: [7.4, 16.4] };
    const [foot, up] = [low + 0.05, Math.min(5.75, HIGHEST - 0.7)];
    const under = foot - 0.3;
    site.box(rooms, [under, up], b.under(up, rnd() < 0.5 ? b.wall : b.accent), null);
    site.soffit({ u: [-2, 1.4], v: [7.4, front] }, under, b.solid(CEDAR, PATTERN.planks));
    ridge = Math.max(tall, slimRoof(rooms, up, { u: [-W - 0.6, 2], v: [6.4, 16.9] }));
    b.window("front", 7.4, -5.2, foot + 0.15, 4.2, 2.35, up, { ...dark, shape: SHAPE.patio, cols: 4 }, rnd() < 0.5);
    b.window("front", 7.4, -0.4, foot + 0.9, 1.6, 1.4, up, { ...dark, cols: 2 });
    b.window("left", -W, 12, foot + 0.9, 2.6, 1.3, up, { ...dark, cols: 2 }, rnd() < 0.3);
    b.window("right", 1.4, 13.6, foot + 1.1, 1.8, 1, up, dark);
    b.window("back", 16.4, -4.6, foot + 0.4, 3, 2, up, { ...dark, cols: 3 }, rnd() < 0.4);
    b.window("back", 16.4, -0.4, foot + 1.3, 1, 0.7, up, { ...dark, shape: SHAPE.frosted });
    if (b.small) {
      const floor: Rect = { u: [-W - 0.15, -2.6], v: [5.9, 7.4] };
      site.slab(floor, [foot - 0.2, foot], bronze, b.solid(CEDAR, PATTERN.planks), bronze);
      railing(b, "front", 6, [-W, -2.7], foot, bronze);
      railing(b, "left", -W, [6, 7.4], foot, bronze);
      planters(b, { u: [-7.6, -4.6], v: [6.2, 6.5] }, foot);
      site.box({ u: [-3, -1.3], v: [7.28, 7.4] }, [foot, up - 0.05], wood, null);
    }
  }
  if (b.near) {
    // The low wall of stone in the front yard.
    const cap = b.solid(BRONZE);
    site.box({ u: [2.2, 8.9], v: [1.1, 1.4] }, [0, 0.62], stone, null);
    site.box({ u: [2.14, 8.96], v: [1.04, 1.46] }, [0.62, 0.7], cap, cap);
    b.blooms.push({ u: 3.2, v: 1.8, y: 0.45, r: 0.5 }, { u: 8, v: 1.85, y: 0.4, r: 0.42 });
  }
  const terrace = { rect: { u: [-2.2, W + 0.4], v: [back, back + 3] } as Rect, color: LIMESTONE, code: PATTERN.pavers };
  if (level < 3) b.floors.push(terrace);
  return { ...b.done(back, { u: -0.75, v: front }, 3.4, Math.max(ridge, tall)), fence: SAND[(lot.wall + 1) % SAND.length] };
}

/** Beams side by side over a terrace, on two rails. Farther away they are one plate with the lines painted on it. */
function pergola(b: Builder, { u, v }: Rect, y: number, color: Color): void {
  const { site } = b;
  const paint = b.solid(color);
  if (site.level !== 1) {
    site.box({ u, v }, [y, y + 0.14], paint, b.solid(color, PATTERN.slats));
    return;
  }
  for (const at of [v[0] + 0.35, v[1] - 0.35]) site.box({ u, v: [at - 0.06, at + 0.06] }, [y, y + 0.16], paint);
  const many = Math.round((u[1] - u[0]) / 0.42);
  for (let k = 0; k <= many; k++) {
    const at = u[0] + 0.06 + ((u[1] - u[0] - 0.12) * k) / many;
    site.box({ u: [at - 0.05, at + 0.05], v }, [y + 0.16, y + 0.32], paint);
  }
}

/** A long box of earth with bushes in bloom. */
function planters(b: Builder, { u, v }: Rect, y: number): void {
  const paint = b.solid(BRONZE);
  b.site.box({ u, v }, [y, y + 0.42], paint, b.solid(new Color("#4b3a2a")));
  const many = Math.round((u[1] - u[0]) / 0.9);
  for (let k = 0; k < many; k++) b.blooms.push({ u: u[0] + ((k + 0.5) * (u[1] - u[0])) / many, v: (v[0] + v[1]) / 2, y: y + 0.42, r: 0.3 + b.rnd() * 0.2 });
}

/** A railing of thin bars. From farther away only its two rails are left. */
function railing(b: Builder, side: Side, plane: number, span: readonly [number, number], y: number, paint: Ink): void {
  const { site } = b;
  const isFront = side === "front" || side === "back";
  const bar = (a0: number, a1: number, y0: number, y1: number, half: number): void => {
    const across = [plane - half, plane + half] as const;
    site.box(isFront ? { u: [a0, a1], v: across } : { u: across, v: [a0, a1] }, [y0, y1], paint);
  };
  bar(span[0], span[1], y + 0.96, y + 1.02, 0.03);
  bar(span[0], span[1], y + 0.08, y + 0.12, 0.02);
  if (site.level !== 1) return;
  const many = Math.round((span[1] - span[0]) / 0.22);
  for (let k = 0; k <= many; k++) {
    const a = span[0] + ((span[1] - span[0]) * k) / many;
    bar(a - 0.013, a + 0.013, y + 0.12, y + 0.96, 0.013);
  }
}

/* The fifties: white walls, pierced blocks, a roof that floats or folds, one door in a bright colour */

const CHALK = colors("#f3f0e8", "#ebe8dd", "#f5f1e6", "#e9ede6");
const POPS = colors("#1f9c96", "#ee6a4a", "#efab40", "#7fccc0", "#d9553c");
const WHITE = new Color("#f3f1ea");
const BRICK = new Color("#c58f62");

export function fifties(site: Site, rnd: Rnd): Home {
  const { lot } = site;
  const pop = POPS[lot.roof % POPS.length];
  const b = new Builder(site, rnd, { wall: CHALK[lot.wall % CHALK.length], accent: rnd() < 0.5 ? pop.clone().lerp(WHITE, 0.55) : BRICK.clone().lerp(WHITE, 0.35), trim: WHITE, frontDoor: pop });
  const size = sizeOf(site, rnd);
  const home = size === 2 ? motel(b, pop) : bungalow(b, pop, size === 1);
  if (b.near) {
    // Pierced blocks along the pavement, and two globes on posts beside the path.
    const blocks = b.solid(WHITE, PATTERN.screen);
    const cap = b.solid(WHITE);
    const from = home.door.u + 1.1;
    site.box({ u: [from, 8.9], v: [1.1, 1.3] }, [0, 0.9], blocks, null);
    site.box({ u: [from - 0.05, 8.95], v: [1.05, 1.35] }, [0.9, 0.98], cap, cap);
  }
  if (b.small) for (const u of [home.door.u + 1.3, 7.6]) globe(b, u, 1.8, 2.1);
  return { ...home, fence: new Color("#dfd9cc") };
}

/** A white ball of light on a thin post that begins `from` metres up. */
function globe(b: Builder, u: number, v: number, y: number, r = 0.17, from = 0): void {
  const { site } = b;
  // Opal glass is white by day, and dark at night when nobody has turned it on.
  const paint = b.porchOn ? ink(SURFACE.lamp, new Color(1, 0.82, 0.58), { extra: 0.35 }) : b.solid(WHITE);
  site.box({ u: [u - 0.03, u + 0.03], v: [v - 0.03, v + 0.03] }, [from, y - r * 0.7], b.solid(WHITE), null);
  if (site.level === 1) {
    const [x, z] = site.at(u, v);
    const floor = STREET_Y;
    const RINGS = r > 0.3 ? 6 : 4;
    for (let k = 0; k < RINGS; k++) {
      const [a0, a1] = [(k / RINGS) * Math.PI, ((k + 1) / RINGS) * Math.PI];
      site.out.drum(x, z, floor + y - Math.cos(a0) * r, floor + y - Math.cos(a1) * r, Math.sin(a0) * r + 1e-3, Math.sin(a1) * r + 1e-3, r > 0.3 ? 12 : 8, paint);
    }
  } else site.box({ u: [u - r * 0.8, u + r * 0.8], v: [v - r * 0.8, v + r * 0.8] }, [y - r * 0.8, y + r * 0.8], paint);
  if (b.porchOn && from === 0) site.lamp(u, v, 0, 0, { color: [1, 0.76, 0.5], power: 0.75, reach: 4, high: 0.7 });
}

/** One long floor with deep eaves, a carport and a screen of blocks. Its roof is one flat plate, or folds like paper. */
function bungalow(b: Builder, pop: Color, folded: boolean): Home {
  const { site, rnd } = b;
  const { lot } = site;
  const E = 2.75;
  const [front, back] = [8.6, 19.6];
  b.walls({ u: [-2.2, W], v: [front, back] }, [0, E]);
  b.walls({ u: [-W, -2.2], v: [11, back] }, [0, E], b.accent);
  const coat = b.solid(COAT, PATTERN.coat);
  const edge = b.solid(WHITE);
  const steel = { bronze: true, band: 0.03 } as const;
  const over: Rect = { u: [-8.7, 8.7], v: [FRONT - 1.4, 20.8] };
  let top = E + 0.28;
  if (folded) {
    // The carport keeps a flat roof; over the rooms four folds stand side by side, with glass in their gables.
    site.slab({ u: [-8.7, -2.6], v: over.v }, [E, top], edge, coat, edge);
    // The walls go on up to the folds.
    site.wall("right", W, [front, back], [E, E + 0.62], b.wall);
    site.wall("left", -2.2, [front, back], [E, E + 0.36], b.wall);
    const FOLDS = 4;
    const [from, wide] = [-2.6, 11.3 / 4];
    const crest = E + 1.05;
    for (let k = 0; k < FOLDS; k++) site.fold({ u: [from + k * wide, from + (k + 1) * wide], v: [front - 1.7, back + 1.3] }, [E + 0.1, crest], { lid: coat, edge, glass: b.solid(GLASS), wall: [front, back], sides: [k === 0, k === FOLDS - 1] });
    site.raise({ u: [-2.6, 8.7], v: over.v }, E + 0.6);
    top = crest + 0.1;
  } else {
    site.slab(over, [E, top], rnd() < 0.4 ? b.solid(pop) : edge, coat, edge);
    site.raise(over, top);
    // A part of the roof stands higher, with a band of windows under it.
    const high: Rect = { u: [-0.4, 5.6], v: [10.4, 17.4] };
    const lid = top + 0.62;
    b.walls(high, [top, lid]);
    for (const [side, plane, middle, wide] of [["front", 10.4, 2.6, 5.6], ["back", 17.4, 2.6, 5.6], ["left", -0.4, 13.9, 6.4], ["right", 5.6, 13.9, 6.4]] as const)
      b.window(side, plane, middle, top + 0.1, wide, 0.42, lid, { ...steel, cols: 5, blind: 0 }, side === "front" || side === "back" ? rnd() < 0.5 : false);
    site.slab({ u: [-1.1, 6.3], v: [9.7, 18.1] }, [lid, lid + 0.2], edge, coat, edge);
    site.raise(high, lid + 0.2);
    top = lid + 0.2;
  }
  b.window("front", front, 4.4, 0.3, 4.6, 2.15, E, { ...steel, cols: 4 }, true);
  b.frontDoorAt(front, -0.9, E);
  // A panel in the bright colour under the high window beside the door.
  b.window("front", front, 1.15, 1.35, 1, 1.1, E, { ...steel, cols: 1 });
  if (b.small) {
    site.box({ u: [0.65, 1.65], v: [front - 0.06, front] }, [0.25, 1.28], b.solid(pop, PATTERN.smooth, TRIM_LIFT), null);
    for (const u of [-8.3, -5.4, -2.5]) b.post(u, FRONT - 1.1, E, 0.1, edge);
    // The screen stands beside the way to the door.
    const blocks = b.solid(WHITE, PATTERN.screen);
    site.box({ u: [-2.35, -2.2], v: [FRONT - 0.6, front] }, [0, E - 0.02], blocks, null);
    site.opening("front", 11, -6.6, 0.05, 0.95, 2.1, { shape: SHAPE.door, color: b.trim, band: 0.07 }, E);
    if (!folded) {
      site.machine(7.4, 14.4, E + 0.28, 1.25, 1, METAL, lot.seed);
      b.pipes([[-3.4, 13, E + 0.28], [6.8, 18.4, E + 0.28], [7.6, 10.6, E + 0.28]]);
    }
    site.machine(-5.4, 16.4, E + 0.28, 0.95, 0.85, METAL, lot.seed);
    b.pipes([[-6.8, 18.6, E + 0.28]]);
  }
  b.window("right", W, 12.2, 1.5, 1.8, 0.7, E, { ...steel, cols: 3 });
  b.window("right", W, 16.8, 0.9, 1.6, 1.3, E, steel, rnd() < 0.4);
  b.window("left", -W, 15, 1.5, 1.8, 0.7, E, { ...steel, cols: 3 });
  b.window("back", back, 1.6, 0.05, 4.4, 2.2, E, { ...steel, shape: SHAPE.patio, cols: 4, band: 0.05 }, true);
  b.window("back", back, 6.1, 1.4, 1.6, 0.8, E, { ...steel, cols: 2 });
  b.window("back", back, -3.8, 0.9, 1.6, 1.3, E, { ...steel, cols: 2 });
  b.window("back", back, -6.5, 1.5, 0.9, 0.6, E, { ...steel, shape: SHAPE.frosted, cols: 1 });
  b.lantern("back", back, 4.2, 2.05, 0.8);
  if (b.porchOn) {
    // A lamp under the roof of the carport.
    site.box({ u: [-5.5, -4.9], v: [5.9, 6.1] }, [E - 0.08, E - 0.01], ink(SURFACE.lamp, new Color(1, 0.7, 0.4), { extra: 0.55 }), null);
    site.lamp(-5.2, 6, 0, 0, { color: GLOW.soft, power: 0.8, reach: 5.4, high: 0.7 });
  }
  return { ...b.done(back, { u: -0.9, v: front }, 1.6, top), drive: 11 };
}

/** A small motel: four rooms on each of two floors, a gallery with bright panels, and a pylon of brick with a ball of light. */
function motel(b: Builder, pop: Color): Home {
  const { site, rnd } = b;
  const [front, back] = [9.8, 18.6];
  const [slab, eaves] = [2.72, 5.5];
  const steel = { bronze: true, band: 0.04 } as const;
  const edge = b.solid(WHITE);
  const rail = 8.1;
  b.walls({ u: [-W, W], v: [front, back] }, [0, eaves]);
  site.slab({ u: [-8.7, 8.7], v: [7.2, 19.5] }, [eaves, eaves + 0.24], edge, b.solid(COAT, PATTERN.coat), edge);
  site.raise({ u: [-8.7, 8.7], v: [7.2, 19.5] }, eaves + 0.24);
  site.slab({ u: [-W, W], v: [rail, front] }, [slab, slab + 0.18], edge, b.solid(CONCRETE, PATTERN.concrete), edge);
  const wide = (2 * W) / 4;
  for (const [floor, y] of [0, slab + 0.18].entries())
    for (let k = 0; k < 4; k++) {
      const [u, under] = [-W + k * wide, floor === 0 ? slab : eaves];
      const color = POPS[(site.lot.roof + k + floor * 2) % POPS.length];
      site.opening("front", front, u + 0.85, y + 0.05, 0.98, 2.1, { shape: SHAPE.door, color, band: 0.07, seed: rnd() }, under);
      b.window("front", front, u + 2.65, y + 0.75, 1.75, 1.35, under, { ...steel, cols: 2 }, rnd() < 0.45);
      b.window("back", back, u + 1.2, y + 1.5, 0.7, 0.6, under, { ...steel, shape: SHAPE.frosted });
      b.window("back", back, u + 2.8, y + 0.9, 1.5, 1.2, under, { ...steel, cols: 2 });
      if (floor === 1 && b.small) site.box({ u: [u + 0.12, u + wide - 0.12], v: [rail + 0.02, rail + 0.07] }, [slab + 0.3, slab + 1.12], k % 2 ? edge : b.solid(color));
    }
  if (b.small) {
    for (let k = 0; k <= 4; k++) b.post(-W + 0.06 + k * ((2 * W - 0.12) / 4), rail + 0.06, eaves, 0.11, edge);
    // Stairs behind a wall of pierced blocks at the end of the gallery.
    site.box({ u: [W - 0.02, W + 0.2], v: [rail - 0.4, front + 0.1] }, [0, eaves], b.solid(WHITE, PATTERN.screen), null);
    site.machine(2.6, 13.6, eaves + 0.24, 1.4, 1, METAL, site.lot.seed);
    site.machine(-3.2, 15.6, eaves + 0.24, 1, 0.8, METAL, site.lot.seed);
    b.pipes([[5.6, 12, eaves + 0.24], [-6, 12.4, eaves + 0.24]]);
  }
  // The pylon with its ball of light over the forecourt.
  const pylon: Rect = { u: [-W, -W + 1], v: [6.6, 8] };
  const high = Math.min(7.3, HIGHEST - 0.9);
  site.box(pylon, [0, high], b.solid(BRICK, PATTERN.stone), b.solid(WHITE));
  if (b.small) {
    globe(b, -W + 0.5, 7.3, high + 0.5, 0.38, high);
    site.box({ u: [-W + 1.02, -W + 1.1], v: [6.9, 7.7] }, [high - 2.6, high - 0.5], b.solid(pop));
  }
  if (b.porchOn)
    for (const k of [0, 1, 2, 3]) {
      const u = -W + k * wide + 1.5;
      site.box({ u: [u - 0.1, u + 0.1], v: [rail + 0.75, rail + 0.95] }, [slab - 0.09, slab - 0.01], ink(SURFACE.lamp, new Color(1, 0.72, 0.42), { extra: 0.55 }), null);
      site.lamp(u, rail + 0.85, 0, 0, { color: GLOW.soft, power: 0.5, reach: 3.6, high: 0.9 });
    }
  return { ...b.done(back, { u: -W + wide + 0.85, v: rail }, 1, high + 0.9), drive: 7.8 };
}

/* The patio: cream walls, clay tiles, arches, iron, flowers on the walls */

const CREAM = colors("#f3e9d3", "#efd9ab", "#ecc6a6", "#f6efe0", "#e9d2b4");
const CLAY = colors("#c4683f", "#b85d3c", "#cb7a50", "#ad5a3e", "#c0714e");
const SHUTTERS = colors("#8e9a74", "#7d4a2d", "#5e7f86");
const FOOT = new Color("#c98b69");
const TERRACOTTA = new Color("#bf7550");
const POOL = new Color("#4f9aa0");

export function patio(site: Site, rnd: Rnd): Home {
  const { lot } = site;
  const b = new Builder(site, rnd, {
    wall: CREAM[lot.wall % CREAM.length], accent: CREAM[(lot.wall + 3) % CREAM.length], tiles: CLAY[lot.roof % CLAY.length],
    fascia: new Color("#8a5a3c"), trim: new Color("#f7f0e0"), frontDoor: new Color("#6d3f24"), garageDoor: new Color("#7a4a2c"),
  });
  b.roof.flatTiles = false;
  b.roof.pitch = 0.32;
  const size = sizeOf(site, rnd);
  const home = size === 2 ? townhouse(b) : court(b, size === 1);
  return { ...home, fence: CREAM[(lot.wall + 1) % CREAM.length] };
}

/** Wooden shutters on both sides of a window. */
function shutters(b: Builder, side: Side, plane: number, middle: number, sill: number, wide: number, high: number, color: Color): void {
  if (!b.small) return;
  for (const s of [-1, 1]) b.site.opening(side, plane, middle + s * (wide / 2 + 0.42), sill, 0.46, high, { shape: SHAPE.vent, color, band: 0.04 }, 0);
}

/** A band in the colour of clay along the foot of a wall. */
function footBand(b: Builder, side: Side, plane: number, span: readonly [number, number]): void {
  if (b.small) b.site.wall(side, plane + (side === "front" || side === "left" ? -0.006 : 0.006), span, [0, 0.42], b.solid(FOOT, PATTERN.smooth, TRIM_LIFT));
}

/** Flowers that climb a wall: balls of leaves, half of each behind the plaster. */
function climber(b: Builder, side: Side, plane: number, middle: number, high: number): void {
  const n = side === "front" || side === "left" ? -1 : 1;
  const isFront = side === "front" || side === "back";
  for (let y = 0.3, k = 0; y < high; y += 0.5, k++) {
    const [a, out, r] = [middle + Math.sin(k * 1.7 + b.site.lot.seed * 9) * 0.32, plane + n * 0.12, 0.3 + (y / high) * 0.32 + b.rnd() * 0.1];
    b.blooms.push({ u: isFront ? a : out, v: isFront ? out : a, y, r });
  }
}

/** Three wings around a court behind a wall with a gate. The larger one has a small tower. */
function court(b: Builder, tower: boolean): Home {
  const { site, rnd } = b;
  const E = 2.8;
  const wood = SHUTTERS[site.lot.roof % SHUTTERS.length];
  const [inner, back] = [13.8, 20];
  const main: Rect = { u: [-W, W], v: [inner, back] };
  b.walls(main, [0, E]);
  const ridge = site.hip(main, E, b.roof);
  // Both roofs run on into the slope of the main one, up to where their ridges meet it.
  b.garage(16.7, 2.7, "gable");
  const end = 7.6;
  const wing: Rect = { u: [3.5, end], v: [8, 15.9] };
  b.walls(wing, [0, 2.7], b.accent);
  site.gable(wing, 2.7, "v", b.roof, b.under(20, b.accent), [true, false]);

  // The wall of the court, its gate and its cap of tiles.
  const cap = b.solid(CLAY[site.lot.roof % CLAY.length]);
  const run = (u: readonly [number, number], high: number): void => {
    site.box({ u, v: [8, 8.28] }, [0, high], b.wall, null);
    site.box({ u: [u[0] - 0.02, u[1] + 0.02], v: [7.92, 8.36] }, [high, high + 0.12], cap, cap);
  };
  run([-2, -0.35], 1.9);
  run([1.85, 3.5], 1.9);
  run([-0.35, 1.85], 2.75);
  site.opening("front", 8, 0.75, 0.03, 1.4, 2.35, { shape: SHAPE.porch, color: b.frontDoor, band: 0.12, lit: b.porchOn ? LIT.warm : LIT.dark, seed: rnd() }, 0);
  if (b.porchOn) site.lamp(0.75, 7.9, 0, -1, { color: GLOW.warm, power: 1.1, reach: 5, high: 0.8 });

  // Arches along the court, and the fountain in its middle.
  for (const [k, u] of [-1.05, 0.75, 2.55].entries()) site.opening("front", inner, u, 0.04, 1.35, 2.3, { shape: SHAPE.porch, color: b.frontDoor, band: 0.1, lit: k === 1 && b.someone ? LIT.warm : LIT.dark, seed: rnd() }, E);
  if (b.someone) site.lamp(0.75, inner - 0.1, 0, -1, { color: GLOW.warm, power: 0.9, reach: 4.4, high: 0.8 });
  if (b.small) {
    const [x, z] = site.at(0.75, 11);
    const stone = b.solid(new Color("#d9c7a8"));
    const ground = STREET_Y;
    site.out.drum(x, z, ground, ground + 0.45, 0.95, 0.95, 8, stone, b.solid(POOL));
    site.out.drum(x, z, ground + 0.45, ground + 1.1, 0.14, 0.1, 6, stone);
    site.out.drum(x, z, ground + 1.1, ground + 1.22, 0.2, 0.42, 8, stone, b.solid(POOL));
    b.floors.push({ rect: { u: [-2, 3.5], v: [8.28, inner] }, color: TERRACOTTA, code: PATTERN.pavers });
    climber(b, "front", 8, -1.35, 2.1);
    climber(b, "left", 3.5, 9.6, 2.6);
    b.blooms.push({ u: 3.1, v: 8.1, y: 2.05, r: 0.42 }, { u: 2.5, v: 8.1, y: 2, r: 0.34 });
    b.pipes([[-4.6, 16.4, ridge - 0.45], [5.4, 17.8, ridge - 0.5]]);
    // The chimney with a small roof of its own.
    site.box({ u: [6, 6.8], v: [15.2, 16] }, [E, ridge + 0.35], b.wall, null);
    site.box({ u: [5.92, 6.88], v: [15.12, 16.08] }, [ridge + 0.35, ridge + 0.47], cap, cap);
  }
  const panes = { bronze: true, cols: 2, rows: 3, band: 0.08 } as const;
  b.window("front", 8, 5.55, 0.6, 1.5, 1.7, 2.7, { ...panes, shape: SHAPE.arched }, true);
  shutters(b, "front", 8, 5.55, 0.6, 1.62, 1.35, wood);
  footBand(b, "front", 8, [3.5, end]);
  footBand(b, "right", end, [8, inner]);
  footBand(b, "right", W, [inner, back]);
  b.window("right", end, 10.8, 0.95, 1.1, 1.3, 2.7, panes);
  shutters(b, "right", end, 10.8, 0.95, 1.1, 1.3, wood);
  b.window("right", W, 17, 0.95, 1.3, 1.3, E, panes, rnd() < 0.4);
  b.window("left", -W, 18.3, 0.95, 1.1, 1.3, E, panes);
  footBand(b, "back", back, [-W, W]);
  b.window("back", back, -0.9, 0.05, 2.6, 2.2, E, { shape: SHAPE.patio, bronze: true, cols: 3 }, true);
  b.window("back", back, 3.4, 0.8, 1.1, 1.5, E, { ...panes, shape: SHAPE.arched });
  b.window("back", back, 6.2, 0.95, 1.1, 1.3, E, panes, rnd() < 0.4);
  shutters(b, "back", back, 6.2, 0.95, 1.1, 1.3, wood);
  b.window("back", back, -5, 0.95, 1.2, 1.3, E, panes);
  shutters(b, "back", back, -5, 0.95, 1.2, 1.3, wood);
  b.patio([-2.8, 1.6], back, 2.8);
  b.lantern("back", back, 1.4, 2, 0.8);
  let high = ridge;
  if (tower && !site.lot.low) {
    const at: Rect = { u: [-4.8, -2.05], v: [13.2, 16.2] };
    const top = 5.9;
    b.walls(at, [0, top]);
    high = site.hip(at, top, b.roof, 0.38);
    for (const [side, plane, middle] of [["front", 13.2, -3.42], ["back", 16.2, -3.42], ["left", -4.8, 14.7], ["right", -2.05, 14.7]] as const)
      for (const s of [-0.62, 0.62]) b.window(side, plane, middle + s, top - 1.65, 0.62, 1.25, top, { ...panes, shape: SHAPE.arched, cols: 1, rows: 2, band: 0.07, blind: 0 }, s > 0 && rnd() < 0.6);
  }
  return b.done(back, { u: 0.75, v: 8 }, -0.9, high);
}

/** Two floors behind an arcade that carries a terrace with an iron railing, and a low wing. */
function townhouse(b: Builder): Home {
  const { site, rnd } = b;
  const wood = SHUTTERS[site.lot.roof % SHUTTERS.length];
  const [front, back] = [9.4, 18.6];
  const E = Math.min(5.7, HIGHEST - ((back - front) / 2 + 0.5) * b.roof.pitch);
  const up = E - 2.7;
  const body: Rect = { u: [-6.6, W], v: [front, back] };
  b.walls(body, [0, E]);
  const ridge = site.hip(body, E, b.roof);
  b.garage(front + 2.8, 2.7, "hip");
  site.box({ u: [-1.9, W], v: [7.4, front] }, [0, 2.78], b.under(2.78), null);
  site.slab({ u: [-1.98, W + 0.12], v: [7.26, front] }, [2.78, up], b.solid(FOOT), b.solid(TERRACOTTA, PATTERN.pavers), b.solid(FOOT));
  for (let k = 0; k < 4; k++) {
    const isDoor = k === 0;
    site.opening("front", 7.4, -0.65 + k * 2.4, 0.04, 1.7, 2.45, { shape: SHAPE.porch, color: b.frontDoor, band: 0.12, lit: (isDoor ? b.porchOn : b.someone && rnd() < 0.5) ? LIT.warm : LIT.dark, seed: rnd() }, 2.75);
  }
  if (b.porchOn) site.lamp(-0.65, 7.3, 0, -1, { color: GLOW.warm, power: 1.1, reach: 5, high: 0.8 });
  footBand(b, "front", 7.4, [-1.9, W]);
  footBand(b, "back", back, [-6.6, W]);
  footBand(b, "right", W, [7.4, back]);
  const panes = { bronze: true, cols: 2, rows: 3, band: 0.08 } as const;
  // A door to the terrace over the arcade, and windows with shutters beside it.
  b.window("front", front, 2.2, up + 0.06, 1.5, 2.2, E, { ...panes, shape: SHAPE.arched, rows: 4 }, rnd() < 0.5);
  b.window("front", front, 5.9, up + 0.75, 1, 1.35, E, panes, rnd() < 0.3);
  shutters(b, "front", front, 5.9, up + 0.75, 1, 1.35, wood);
  b.window("front", front, -0.9, up + 0.75, 1, 1.35, E, panes);
  shutters(b, "front", front, -0.9, up + 0.75, 1, 1.35, wood);
  b.window("front", front, -4.6, up + 0.9, 0.7, 1.15, E, { ...panes, shape: SHAPE.arched, cols: 1 });
  if (b.small) {
    const iron = b.solid(DARK);
    railing(b, "front", 7.38, [-1.86, W], up, iron);
    railing(b, "right", W, [7.4, front], up, iron);
    climber(b, "front", 7.4, W - 0.4, 2.7);
    climber(b, "right", W, 9, Math.min(5, E));
    b.blooms.push({ u: 7.2, v: 7.9, y: 3.1, r: 0.5 }, { u: 6.3, v: 7.8, y: 3.1, r: 0.4 });
    b.pipes([[-2, 13, ridge - 0.7], [4.4, 15.2, ridge - 0.6]]);
    site.box({ u: [5.4, 6.2], v: [12.4, 13.2] }, [E, ridge + 0.3], b.wall, null);
    const cap = b.solid(CLAY[site.lot.roof % CLAY.length]);
    site.box({ u: [5.32, 6.28], v: [12.32, 13.28] }, [ridge + 0.3, ridge + 0.42], cap, cap);
  }
  for (const [v, y, main] of [[12, up + 0.75, 0.3], [16.2, up + 0.75, 0], [14.4, 0.95, 0.4]] as const) {
    b.window("right", W, v, y, 1.1, 1.3, y > 2 ? E : 2.8, panes, rnd() < main);
    shutters(b, "right", W, v, y, 1.1, 1.3, wood);
  }
  b.window("left", -6.6, 14.6, up + 0.8, 1, 1.2, E, panes);
  b.window("left", -6.6, 16.4, 0.95, 1, 1.2, 2.8, panes);
  b.window("back", back, 0.4, 0.05, 2.7, 2.2, 2.8, { shape: SHAPE.patio, bronze: true, cols: 3 }, true);
  b.window("back", back, 5, 0.9, 1.2, 1.4, 2.8, { ...panes, shape: SHAPE.arched });
  b.window("back", back, -4.2, 0.95, 1.1, 1.3, 2.8, panes);
  for (const [k, u] of [-4.6, -1, 2.4, 5.8].entries()) {
    b.window("back", back, u, up + 0.7, 1.05, 1.4, E, panes, rnd() < 0.3);
    if (k % 2) shutters(b, "back", back, u, up + 0.7, 1.05, 1.4, wood);
  }
  b.patio([-1.4, 3], back, 2.8);
  b.lantern("back", back, 2.4, 2, 0.8);
  return b.done(back, { u: -0.65, v: 7.4 }, 0.4, ridge);
}
