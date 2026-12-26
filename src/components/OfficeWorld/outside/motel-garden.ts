import type { BufferGeometry } from "three";
import { STREET_Y } from "./layout.ts";
import { DRIVE, GAME, GARDEN_LAMPS, GARDEN_Y, PALMS, POOL, poolLine, SITE, STREET_WALL, toPool } from "./motel-layout.ts";
import { label } from "./motel-letters.ts";
import { ALU, CORAL, gardenLamp, GLOBE, LEDGE, lounger, MIST, parasol, pot, SCREEN, shellChair, STEEL, SUN, swords, table, TEAL, WHITE, WOOD } from "./motel-pieces.ts";
import { BLOCK, MotelWriter, paint, PART, type P3, type Paint } from "./motel-writer.ts";
import { PlantWriter } from "./plants.ts";
import { random } from "./random.ts";

/** The court of the motel: its ground, the pool with all that stands around it, the wall along the street, and what grows. */

const GROUND = paint("#8f8a80", 0.3, PART.ground);
const KERB = paint("#a8a195", 0.2);
const LEAF = paint("#6d8f76", 0.2);
const SIGN = paint("#1a6f73", 0.4, PART.label, { use: 0 });
/** One sees through the holes of a wall that stands alone. */
const OPEN_SCREEN: Paint = { ...SCREEN, code: 1, seed: 0.3 };
const RAD = Math.PI / 180;

/** Turn that lets a chair at this side of the pool look at the water. */
const toWater = (turn: number): number => Math.atan2(-Math.cos(turn), -Math.sin(turn)) / (Math.PI / 2);

function ground(w: MotelWriter): void {
  const { x0, x1, z0, z1 } = SITE;
  w.quad([x0, GARDEN_Y, z1, x1, GARDEN_Y, z1, x1, GARDEN_Y, z0, x0, GARDEN_Y, z0], [0, 1, 0], GROUND, [0, 0, x1 - x0, 0, x1 - x0, z1 - z0, 0, z1 - z0]);
  w.box(x0, x1, STREET_Y - 0.05, GARDEN_Y, z0, z1, KERB, "fblr");
}

/** The rim of the pool, a ladder, a board to jump from, and two things that float. */
function pool(w: MotelWriter): void {
  const pieces = 72;
  const profile = [[0, -0.02], [0, 0.05], [0.03, 0.075], [POOL.rim - 0.03, 0.075], [POOL.rim, 0.05], [POOL.rim, -0.01]] as const;
  const ring = Array.from({ length: pieces + 1 }, (_, k) => {
    const turn = (k / pieces) * Math.PI * 2;
    const [a, b] = [poolLine(turn, 0), poolLine(turn, POOL.rim)];
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [nx, nz] = [(b[0] - a[0]) / long, (b[1] - a[1]) / long];
    return { nx, nz, at: profile.map(([off, y]): P3 => [a[0] + nx * off * (long / POOL.rim), GARDEN_Y + y, a[1] + nz * off * (long / POOL.rim)]) };
  });
  for (let k = 0; k < pieces; k++)
    for (let i = 0; i + 1 < profile.length; i++) {
      const [rise, run] = [profile[i + 1][1] - profile[i][1], profile[i + 1][0] - profile[i][0]];
      const [e, f] = [ring[k], ring[k + 1]];
      const n = (r: typeof e): number[] => [-r.nx * rise, run, -r.nz * rise];
      w.quad([...f.at[i], ...f.at[i + 1], ...e.at[i + 1], ...e.at[i]], [...n(f), ...n(f), ...n(e), ...n(e)], WHITE, [k * 0.3 + 0.3, 0, k * 0.3 + 0.3, 0.1, k * 0.3, 0.1, k * 0.3, 0]);
    }

  const facing = (turn: number, off: number, draw: () => void): void => {
    const [x, z] = poolLine(turn, off);
    w.at(x, GARDEN_Y, z, toWater(turn), draw);
  };
  facing(205 * RAD, 0.36, () => {
    for (const x of [-0.24, 0.24]) w.tube([[x, 0.02, 0], [x, 0.62, 0.02], [x, 0.76, 0.14], [x, 0.76, 0.34], [x, 0.6, 0.48], [x, -0.05, 0.5]], 0.02, 6, STEEL);
    w.box(-0.22, 0.22, 0.06, 0.09, 0.44, 0.52, STEEL, "fblrtu");
    w.solid(-0.27, 0.27, 0, 0.78, -0.03, 0.52);
  });
  facing(4 * RAD, 1.9, () => {
    w.block(-0.3, 0.3, 0, 0.42, -0.95, -0.55, TEAL, "fblrt");
    for (const x of [-0.24, 0.24]) w.box(x - 0.025, x + 0.025, 0, 0.44, 0.5, 0.56, STEEL, "fblr");
    w.box(-0.25, 0.25, 0.44, 0.49, -1.05, 2.75, WHITE, "fblrtu");
    w.box(-0.25, 0.25, 0.4905, 0.494, 1.9, 2.75, TEAL, "t");
    w.solid(-0.26, 0.26, 0, 0.5, -1.05, 2.76);
  });
  // A ring in two colours, and a ball.
  const [rx, ry, rz] = [30.7, GARDEN_Y + 0.035, 36.6];
  const parts = 20;
  for (let k = 0; k < parts; k++) {
    const point = (i: number, j: number): [P3, P3] => {
      const [a, b] = [(-i / parts) * Math.PI * 2, (j / 8) * Math.PI * 2];
      const n: P3 = [Math.cos(a) * Math.cos(b), Math.sin(b), Math.sin(a) * Math.cos(b)];
      return [[rx + Math.cos(a) * 0.36 + n[0] * 0.115, ry + n[1] * 0.115, rz + Math.sin(a) * 0.36 + n[2] * 0.115], n];
    };
    for (let j = 0; j < 8; j++) {
      const q = [point(k, j), point(k + 1, j), point(k + 1, j + 1), point(k, j + 1)];
      w.quad(q.flatMap(([p]) => [...p]), q.flatMap(([, n]) => [...n]), Math.floor(k / 2.5) % 2 ? WHITE : CORAL);
    }
  }
  w.ball(25.9, GARDEN_Y + 0.13, 38.6, 0.17, SUN, 12, 8);
}

/** Chairs in the sun and in the shade around the water. */
function seats(w: MotelWriter): void {
  // On the side of our balcony nothing stands before the water.
  const pairs: readonly [turn: number, shade: Paint | null, cloth: Paint, towel: Paint | null][] = [
    [-142, null, SUN, null],
    [-108, null, TEAL, null],
    [-70, null, CORAL, MIST],
    [-24, TEAL, SUN, null],
    [62, CORAL, MIST, SUN],
    [96, TEAL, CORAL, null],
    [130, SUN, TEAL, CORAL],
  ];
  for (const [degrees, shade, cloth, towel] of pairs) {
    const turn = degrees * RAD;
    const [x, z] = poolLine(turn, 1.62);
    w.at(x, GARDEN_Y, z, toWater(turn), () => {
      lounger(w, -0.56, 0, 0, 0.04, cloth, null);
      lounger(w, 0.56, 0, 0, -0.05, cloth, towel);
      if (shade) parasol(w, 0.1, 0, -1.42, 1.32, shade);
    });
  }
  for (const [degrees, shade, colors] of [[166, TEAL, [CORAL, SUN, WHITE]], [26, SUN, [TEAL, WHITE, CORAL]]] as const) {
    const turn = degrees * RAD;
    const [x, z] = poolLine(turn, 2.05);
    parasol(w, x, GARDEN_Y, z, 1.38, shade);
    table(w, x, GARDEN_Y, z, 0.42, 0.7, WHITE);
    for (const [k, of] of colors.entries()) {
      const a = turn + (k + 0.6) * 2.094;
      shellChair(w, x + Math.cos(a) * 1.02, GARDEN_Y, z + Math.sin(a) * 1.02, toWater(a), of);
    }
    w.tube([[x + 0.18, GARDEN_Y + 0.7, z + 0.1], [x + 0.18, GARDEN_Y + 0.83, z + 0.1]], 0.03, 7, CORAL);
    w.tube([[x - 0.12, GARDEN_Y + 0.7, z - 0.17], [x - 0.12, GARDEN_Y + 0.82, z - 0.17]], 0.03, 7, SUN);
  }
}

/** A bench of boards on two feet. It looks along +out. */
function bench(w: MotelWriter, x: number, z: number, turn: number): void {
  w.at(x, GARDEN_Y, z, turn, () => {
    for (const k of [0, 1, 2]) w.box(-0.8, 0.8, 0.4, 0.44, -0.2 + k * 0.14, -0.08 + k * 0.14, WOOD, "fblrtu");
    for (const k of [0, 1]) w.box(-0.8, 0.8, 0.56 + k * 0.15, 0.68 + k * 0.15, -0.3, -0.27, WOOD, "fblrtu");
    for (const s of [-0.6, 0.6]) {
      w.box(s - 0.03, s + 0.03, 0, 0.4, -0.2, 0.18, WHITE, "fblr");
      w.box(s - 0.03, s + 0.03, 0.3, 0.86, -0.27, -0.23, WHITE, "fblrt");
    }
    w.solid(-0.82, 0.82, 0, 0.45, -0.3, 0.22);
    w.solid(-0.82, 0.82, 0.45, 0.86, -0.31, -0.22);
  });
}

/** Breeze blocks along the street, between piers of stone. */
function streetWall(w: MotelWriter): void {
  const { z, x0, x1, gate } = STREET_WALL;
  const [low, rows, half] = [0.3, 4, 0.05];
  const top = low + rows * BLOCK;
  const y = GARDEN_Y;
  for (const [a, b] of [[x0, gate[0]], [gate[1], x1]] as const) {
    const parts = Math.round((b - a) / 8);
    const step = (b - a) / parts;
    for (let i = 0; i < parts; i++) {
      const blocks = Math.floor((step - 0.5) / BLOCK);
      const [from, to] = [a + i * step + (step - blocks * BLOCK) / 2, a + (i + 1) * step - (step - blocks * BLOCK) / 2];
      w.box(from, to, y, y + low, z - 0.1, z + 0.1, WHITE, "fbt");
      w.at(from, y, z + half, 0, () => w.breeze(0, to - from, low, top, 0, OPEN_SCREEN));
      w.at(to, y, z - half, 2, () => w.breeze(0, to - from, low, top, 0, OPEN_SCREEN));
      w.box(from, to, y + top, y + top + 0.08, z - 0.11, z + 0.11, WHITE, "fbtu");
    }
    for (let i = 0; i <= parts; i++) {
      const x = a + i * step;
      const wide = (step - Math.floor((step - 0.5) / BLOCK) * BLOCK) / 2;
      const [l, r] = [i === 0 ? x : x - wide, i === parts ? x : x + wide];
      const high = i === 0 || i === parts ? 1.75 : 1.62;
      w.box(l, r, y, y + high, z - 0.16, z + 0.16, LEDGE, "fblr");
      w.box(l - 0.04, r + 0.04, y + high, y + high + 0.07, z - 0.2, z + 0.2, WHITE, "fblrtu");
      if (i === 0 || i === parts) {
        const x_ = (l + r) / 2;
        w.tube([[x_, y + high + 0.06, z], [x_, y + high + 0.16, z]], 0.04, 7, ALU);
        w.ball(x_, y + high + 0.31, z, 0.16, GLOBE, 14, 9);
      }
    }
    w.solid(a, b, y, y + 1.75, z - 0.16, z + 0.16);
  }
}

/** A plate on a slim post that says what lies behind. */
function plate(w: MotelWriter, x: number, z: number, turn: number, word: string): void {
  w.at(x, GARDEN_Y, z, turn, () => {
    w.tube([[0, 0, 0], [0, 1.25, 0]], 0.022, 6, STEEL);
    w.box(-0.27, 0.27, 1.18, 1.46, -0.012, 0.012, WHITE, "fblrtu");
    label(w, word, -0.25, 1.195, 0.014, 0.5, SIGN);
    w.at(0, 0, 0, 2, () => label(w, word, -0.25, 1.195, 0.014, 0.5, SIGN));
    w.solid(-0.27, 0.27, 0, 1.47, -0.05, 0.05);
  });
}

export function* drawGarden(w: MotelWriter): Generator<void> {
  w.on(GARDEN_Y, () => {
    ground(w);
    pool(w);
    seats(w);
  });
  yield;
  w.on(GARDEN_Y, () => {
    streetWall(w);
    for (const [x, z, turn] of GARDEN_LAMPS) gardenLamp(w, x, GARDEN_Y, z, turn);
    bench(w, GAME.x1 + 0.75, 29.4, 3);
    bench(w, GAME.x1 + 0.75, 34.6, 3);
    bench(w, 25.2, 30.9, 0);
    plate(w, 33.2, 24.3, 0, "POOL");
    plate(w, 34.6, 41.1, 0.4, "NO DIVING");
    // Pots at the gate, before the lobby and at the ends of the walks.
    for (const [x, z, size, of] of [[33.1, 25.2, 0.34, SUN], [37.3, 25.2, 0.34, SUN], [19.6, 32.4, 0.38, TEAL], [19.6, 34.6, 0.3, CORAL], [46.9, 42.6, 0.36, WHITE], [21.9, 40.6, 0.32, SUN]] as const) {
      pot(w, x, GARDEN_Y, z, size, of);
      swords(w, x, GARDEN_Y + size * 0.9, z, 0.95, 26, LEAF);
    }
    // Stops for the wheels of cars, and posts that keep them off the garden.
    for (let z = 24.6; z < 32; z += 1.5) w.block(DRIVE.x1 + 0.05, DRIVE.x1 + 0.17, STREET_Y, GARDEN_Y + 0.55, z, z + 0.12, WHITE, "fblrt");
    // Trunks stop the drone, crowns give way.
    for (const { x, z, high, kind } of PALMS) {
      const r = kind === "fan" ? 0.17 : 0.24;
      w.solid(x - r, x + r, STREET_Y, STREET_Y + high, z - r, z + r);
    }
  });
}

/** What grows in the court: palms, and beds of desert plants in the gravel between them. */
export function gardenPlants(): BufferGeometry {
  const rnd = random(77);
  const plants = new PlantWriter(rnd, { corners: 40_000, triangles: 26_000 });
  for (const { x, z, high, kind } of PALMS) plants.fanPalm(x, z, high, kind === "stout", [0, 0, 0], 1, 0.26);
  // Along the wall at the street, inside it.
  for (let x = 21; x < 60; x += 1.9 + rnd()) {
    if (x > 32.4 && x < 38) continue;
    const z = 24 + rnd() * 0.35;
    const pick = rnd();
    if (pick < 0.4) plants.agave(x, z, 0.42 + rnd() * 0.22, 1);
    else if (pick < 0.75) plants.shrub(x, z, 0.34 + rnd() * 0.16, 1);
    else plants.barrel(x, z, 0.2 + rnd() * 0.08);
  }
  // The strip between the side wing and the wall of the neighbours.
  for (let z = 26; z < 50; z += 2.3 + rnd()) (rnd() < 0.5 ? plants.shrub(60.2 + rnd() * 0.3, z, 0.42, 2) : plants.agave(60.2, z, 0.5, 2));
  // Beds in the gravel around the foot of the palms.
  for (const { x, z } of PALMS) {
    if (x > 47 || toPool(x, z) < 1) continue;
    for (let k = 0; k < 3; k++) {
      const turn = rnd() * 6.283;
      const far = 0.75 + rnd() * 0.35;
      const [px, pz] = [x + Math.cos(turn) * far, z + Math.sin(turn) * far];
      if (k === 0) plants.rock(px, pz, 0.24 + rnd() * 0.16);
      else if (k === 1) plants.agave(px, pz, 0.36 + rnd() * 0.16, 1);
      else plants.barrel(px, pz, 0.17 + rnd() * 0.09);
    }
  }
  const geometry = plants.geometry();
  geometry.translate(0, GARDEN_Y - STREET_Y, 0);
  return geometry;
}
