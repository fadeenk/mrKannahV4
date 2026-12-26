import { Color } from "three";
import { Builder, CONCRETE, DARK, HIGHEST, METAL, STONE, TRIM_LIFT, W, WOOD, GLOW, type Home } from "./home-builder.ts";
import type { Kind } from "./quarter-lots.ts";
import { LIT, PATTERN, SHAPE, type Ink } from "./quarter-writer.ts";
import type { Rect, Site } from "./quarter-site.ts";
import { desert, fifties, patio } from "./relatives.ts";

/** The three plain kinds of house, and the list of all kinds. */

/** One floor under a long hip roof, with a low porch between the garage and the wide front window. */
function ranch(site: Site, rnd: () => number): Home {
  const b = new Builder(site, rnd);
  const E = 2.9;
  const [front, back] = [9.2, 20.4];
  const body: Rect = { u: [-W, W], v: [front, back] };
  b.walls(body, [0, E]);
  const ridge = site.hip(body, E, b.roof);
  b.garage(12.4, 2.75, rnd() < 0.5 ? "gable" : "hip");
  const grid = rnd() < 0.5 ? { cols: 6, rows: 2 } : { cols: 3, rows: 1 };
  b.window("front", front, 4.4, 0.62, 2.5, 1.5, E, grid, true);
  if (b.small) {
    b.window("front", front, 7, 0.95, 0.9, 1.15, E, { cols: 1, rows: 2 });
    b.frontDoorAt(front, -0.5, E);
    // The porch: a small roof on two pillars.
    site.hip({ u: [-2, 1.6], v: [7.3, 11] }, 2.6, b.roof, 0.35);
    site.box({ u: [-1.9, 1.5], v: [7.35, 7.65] }, [2.2, 2.6], b.under(2.6, b.accent), null);
    b.post(1.32, 7.5, 2.2, 0.34, b.accent);
    b.post(-1.72, 7.5, 2.2, 0.34, b.accent);
    b.lantern("front", front, 0.45, 1.95);
    b.pipes([[-3, 13.2, ridge - 0.55], [3.4, 16.8, ridge - 0.7], [5.2, 13.4, ridge - 0.6]]);
  }
  b.window("right", W, 11.4, 1.45, 0.6, 0.75, E, { shape: SHAPE.frosted, cols: 1 });
  b.window("right", W, 14.4, 0.95, 1.2, 1.2, E);
  b.window("right", W, 18, 0.95, 1.5, 1.2, E, {}, rnd() < 0.4);
  b.window("left", -W, 14, 1.2, 0.9, 0.9, E, { cols: 1 });
  b.window("left", -W, 17.8, 0.95, 1.5, 1.2, E);
  b.window("back", back, -1.1, 0.05, 2.6, 2.1, E, { shape: SHAPE.patio, cols: 2 }, true);
  b.window("back", back, 2.4, 1.05, 1.5, 1, E);
  b.window("back", back, 5.8, 0.9, 1.7, 1.25, E, rnd() < 0.5 ? { cols: 6, rows: 3 } : {});
  if (b.small) b.window("back", back, -4.1, 1.4, 0.6, 0.75, E, { shape: SHAPE.frosted, cols: 1 });
  b.window("back", back, -6.3, 0.95, 1.1, 1.2, E);
  b.patio([-3.4, 1.4], back, 3);
  b.lantern("back", back, 0.75, 2, 0.8);
  if (rnd() < 0.4) site.machine(3.2, 17.4, ridge - 1.35, 1.15, 1, METAL, site.lot.seed);
  return b.done(back, { u: -0.5, v: front }, -1.1, ridge);
}

/** One floor under gables: one over the garage, one over the bay of the living room. */
function gabled(site: Site, rnd: () => number): Home {
  const b = new Builder(site, rnd);
  b.roof.pitch += 0.03;
  const E = 2.85;
  const [front, back] = [10, 20.2];
  const body: Rect = { u: [-W, W], v: [front, back] };
  b.walls(body, [0, E]);
  const ridge = site.gable(body, E, "u", b.roof, b.under(20));
  if (b.small) for (const side of ["left", "right"] as const) site.opening(side, side === "left" ? -W : W, (front + back) / 2, E + 0.62, 0.8, 0.6, { shape: SHAPE.vent, color: b.trim, band: 0.07 });
  b.garage(13, 2.7, "gable");
  // The bay with an arched window, in the second tone.
  const bay: Rect = { u: [2.3, 7.3], v: [8, 13] };
  b.walls(bay, [0, 2.7], b.accent);
  site.gable(bay, 2.7, "v", b.roof, b.under(20, b.accent), [true, false]);
  b.window("front", 8, 4.8, 0.55, 2.3, 1.95, 2.7, { shape: SHAPE.arched, cols: 4, rows: 3 }, true);
  if (b.near) site.box({ u: [2.27, 7.33], v: [7.96, 8] }, [0, 0.4], b.solid(STONE, PATTERN.stone, TRIM_LIFT), b.solid(CONCRETE));
  if (b.small) {
    b.frontDoorAt(front, -0.7, E);
    b.window("front", front, 1, 0.5, 0.5, 1.7, E, { cols: 1, rows: 3 });
    site.shed({ u: [-1.8, 2.1], v: [7.9, front] }, 2.42, "front", b.roof);
    const wood = b.solid(WOOD);
    for (const u of [-1.75, 0.3, 2.05]) b.post(u, 8.05, 2.42, 0.17, wood);
    b.lantern("front", front, 0.2, 1.95);
    b.pipes([[-1, 13, ridge - 0.55], [2.6, 16.8, ridge - 0.7], [-5, 17, ridge - 0.8]]);
  }
  b.window("right", W, 12, 0.95, 1.2, 1.2, E);
  b.window("right", W, 15.8, 1.45, 0.6, 0.75, E, { shape: SHAPE.frosted, cols: 1 });
  b.window("right", W, 18.2, 0.95, 1.4, 1.2, E, {}, rnd() < 0.4);
  b.window("left", -W, 15.2, 0.95, 1.5, 1.2, E);
  b.window("left", -W, 18.4, 1.45, 0.7, 0.7, E, { shape: SHAPE.frosted, cols: 1 });
  b.window("back", back, 3.6, 0.05, 2.5, 2.1, E, { shape: SHAPE.patio, cols: 2 }, true);
  b.window("back", back, 0.2, 1.05, 1.6, 1.05, E, { cols: 4, rows: 2 });
  b.window("back", back, -3.2, 0.95, 1.7, 1.2, E);
  b.window("back", back, -6.4, 0.95, 1, 1.2, E, { cols: 1, rows: 2 });
  if (b.small) b.window("back", back, 6.7, 1.3, 0.6, 0.8, E, { shape: SHAPE.frosted, cols: 1 });
  b.patio([1.6, 6.2], back, 3.2);
  b.lantern("back", back, 5.3, 2, 0.8);
  // A chimney, for the few cold weeks.
  if (b.small && rnd() < 0.5) site.box({ u: [6.1, 7.1], v: [15.6, 16.4] }, [E, ridge + 0.5], b.accent, b.solid(DARK));
  return b.done(back, { u: -0.7, v: front }, 3.6, ridge);
}

/** Two floors under a hip roof, a tower over the entry, and lower roofs over the garage and the bay. */
function tall(site: Site, rnd: () => number): Home {
  const b = new Builder(site, rnd);
  b.roof.pitch = 0.3;
  const [front, back] = [9, 18.6];
  const E = Math.min(5.75, HIGHEST - ((back - front) / 2 + 0.5) * b.roof.pitch);
  const up = E - 2.75;
  const body: Rect = { u: [-6.5, W], v: [front, back] };
  b.walls(body, [0, E]);
  const ridge = site.hip(body, E, b.roof);
  b.garage(12, 2.75, rnd() < 0.35 ? "gable" : "hip");
  if (b.small) {
    // A band in the second tone between the floors, as builders like it here.
    const band: Ink = { ...b.accent, code: 1, lift: TRIM_LIFT };
    site.box({ u: [-6.54, W + 0.04], v: [front - 0.04, back + 0.04] }, [2.78, 3], band, band);
    const tower: Rect = { u: [-1.75, 1.45], v: [7.7, 9.6] };
    const high = Math.min(4.3, E - 0.6);
    b.walls(tower, [0, high], b.accent);
    site.hip(tower, high, b.roof, 0.35);
    site.opening("front", 7.7, -0.15, 0.05, 1.8, 2.9, { shape: SHAPE.porch, color: b.frontDoor, band: 0.16, lit: b.porchOn ? LIT.warm : LIT.dark, seed: rnd() }, high);
    if (b.porchOn) site.lamp(-0.15, 7.6, 0, -1, { color: GLOW.warm, power: 1.1, reach: 5, high: 0.8 });
    site.shed({ u: [1.7, 7.7], v: [7.9, front] }, 2.5, "front", b.roof);
    for (const u of [7.45]) b.post(u, 8.05, 2.5, 0.3, b.accent);
    b.pipes([[-2, 12, ridge - 0.7], [3.6, 15.2, ridge - 0.6]]);
  }
  b.window("front", front, 4.7, 0.5, 2.6, 1.6, 2.5, { cols: 3, rows: 1 }, true);
  b.window("front", front, 4.7, up + 0.55, 2, 1.4, E, { cols: 4, rows: 2 }, rnd() < 0.3);
  b.window("front", front, -3.2, up + 0.6, 1, 1.35, E, { cols: 2, rows: 3 });
  b.window("front", front, -5, up + 0.6, 1, 1.35, E, { cols: 2, rows: 3 });
  if (b.small) b.window("front", front, 1.75, up + 1, 0.55, 0.9, E, { shape: SHAPE.arched, cols: 1 });
  b.window("right", W, 11.6, up + 0.6, 1.1, 1.3, E);
  b.window("right", W, 16.4, up + 1, 0.6, 0.75, E, { shape: SHAPE.frosted, cols: 1 });
  b.window("right", W, 14, 0.95, 1.5, 1.2, 2.8, {}, rnd() < 0.4);
  b.window("left", -6.5, 13.6, up + 0.95, 0.7, 0.8, E, { shape: SHAPE.frosted, cols: 1 });
  b.window("left", -6.5, 16.2, up + 0.6, 1.2, 1.3, E);
  b.window("left", -6.5, 15, 0.95, 1.2, 1.2, 2.8);
  b.window("back", back, 0.6, 0.05, 2.7, 2.1, 2.8, { shape: SHAPE.patio, cols: 2 }, true);
  b.window("back", back, 4.6, 0.95, 1.7, 1.15, 2.8, { cols: 4, rows: 2 });
  b.window("back", back, -3.9, 0.95, 1.3, 1.2, 2.8);
  b.window("back", back, 5.2, up + 0.55, 1.9, 1.4, E, {}, rnd() < 0.45);
  b.window("back", back, 1.6, up + 1, 0.7, 0.75, E, { shape: SHAPE.frosted, cols: 1 });
  b.window("back", back, -1.4, up + 0.6, 1.1, 1.3, E);
  b.window("back", back, -4.4, up + 0.6, 1.5, 1.3, E);
  b.patio([-1.9, 3], back, 2.8);
  b.lantern("back", back, 2.35, 2, 0.8);
  return b.done(back, { u: -0.15, v: 7.7 }, 0.6, ridge);
}

const PLANS: Record<Kind, (site: Site, rnd: () => number) => Home> = { ranch, gable: gabled, tall, desert, fifties, patio };

export const buildHome = (site: Site, rnd: () => number): Home => PLANS[site.lot.kind](site, rnd);
