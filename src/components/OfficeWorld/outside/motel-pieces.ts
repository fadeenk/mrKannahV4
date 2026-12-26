import { label } from "./motel-letters.ts";
import { BLOCK, GLOW, MotelWriter, paint, PART, type P3, type Paint } from "./motel-writer.ts";

/** The pieces of a motel from about 1957, and its colours. Each is drawn in the present frame of the writer. */

export const WHITE = paint("#cdcac1", 0.12);
export const CREAM = paint("#dccfb8", 0.1);
/** Undersides of slabs and roofs. */
export const AQUA = paint("#a9d6d0", 0.12);
export const TEAL = paint("#14898c", 0.55);
export const MIST = paint("#7fc2bc", 0.5);
export const SUN = paint("#e2a030", 0.5);
export const CORAL = paint("#d9573c", 0.5);
export const STEEL = paint("#c9c8c3", 0.7);
export const ALU = paint("#a3a7a6", 0.6);
export const DARK = paint("#2d3234", 0.5);
export const RUBBER = paint("#3a3634", 0.1);
export const WOOD = paint("#8b5d38", 0.35);
export const POT = paint("#d2cdc0", 0.4);
export const TERRAZZO = paint("#c6bcab", 0.7, PART.terrazzo);
export const BRICK = paint("#c9c5ba", 0.15, PART.brick);
export const TEAL_BRICK = paint("#2c8f8f", 0.3, PART.brick);
export const LEDGE = paint("#a98463", 0.1, PART.ledge);
export const SCREEN = paint("#ccc9bf", 0.1, PART.breeze);
export const TILES = paint("#1c8b90", 0.8, PART.mosaic);
export const COATED = paint("#cfcbc1", 0.25, PART.roof);
export const GRILLE = paint("#b9bab4", 0.4, PART.grille);
const FRAME = paint("#c3c4bf", 0.7);
const SIGN = paint("#1a6f73", 0.4, PART.label, { use: 0 });
const LIT_SIGN = paint("#e2a030", 0.4, PART.label, { use: 1 });
export const GLOBE = paint("#e9e0cd", 0.6, PART.lamp, { use: GLOW.globe });
export const NEON = {
  teal: paint("#49d8d2", 0.5, PART.lamp, { use: GLOW.teal }),
  coral: paint("#ff7a5c", 0.5, PART.lamp, { use: GLOW.coral }),
  sun: paint("#ffd45e", 0.5, PART.lamp, { use: GLOW.sun }),
  white: paint("#f6ead2", 0.5, PART.lamp, { use: GLOW.white }),
} as const;

/** The doors in the order one walks past them. */
export const DOORS = [TEAL, SUN, CORAL, TEAL, MIST, CORAL, TEAL, SUN].map((of): Paint => ({ ...of, part: PART.door }));
export const PANELS = [TEAL, WHITE, MIST, SUN, TEAL, WHITE, CORAL, MIST] as const;

/** Nobody in, a lit room, a room behind drawn curtains, a screen's light. */
export type Room = 0 | 1 | 2 | 3;
const roomOf = (w: MotelWriter): Room => {
  const pick = w.rnd();
  return pick < 0.38 ? 0 : pick < 0.66 ? 1 : pick < 0.93 ? 2 : 3;
};

/** A pane with the room behind it. Its size goes with it, because the room is drawn in metres. `sill` is its foot over the floor. */
export function pane(w: MotelWriter, x0: number, x1: number, y0: number, y1: number, z: number, use: Room = roomOf(w), seed = w.rnd()): void {
  w.quad([x0, y0, z, x1, y0, z, x1, y1, z, x0, y1, z], [0, 0, 1], { ...FRAME, part: PART.pane, seed, use }, undefined, [x1 - x0, y1 - y0]);
}

/** The four sides of a hole in a wall. */
export function reveal(w: MotelWriter, x0: number, x1: number, y0: number, y1: number, z: number, deep: number, of: Paint): void {
  w.quad([x0, y0, z, x0, y0, z - deep, x0, y1, z - deep, x0, y1, z], [1, 0, 0], of);
  w.quad([x1, y0, z - deep, x1, y0, z, x1, y1, z, x1, y1, z - deep], [-1, 0, 0], of);
  w.quad([x0, y1, z - deep, x1, y1, z - deep, x1, y1, z, x0, y1, z], [0, -1, 0], of);
  w.quad([x0, y0, z, x1, y0, z, x1, y0, z - deep, x0, y0, z - deep], [0, 1, 0], of);
}

/** Bars along the edges of a hole, and `posts` between them. */
function frame(w: MotelWriter, x0: number, x1: number, y0: number, y1: number, z: number, posts: readonly number[]): void {
  const f = 0.045;
  w.box(x0, x0 + f, y0, y1, z, z + 0.04, FRAME, "fr");
  w.box(x1 - f, x1, y0, y1, z, z + 0.04, FRAME, "fl");
  w.box(x0 + f, x1 - f, y1 - f, y1, z, z + 0.04, FRAME, "fu");
  w.box(x0 + f, x1 - f, y0, y0 + f, z, z + 0.05, FRAME, "ft");
  for (const x of posts) w.box(x - 0.028, x + 0.028, y0 + f, y1 - f, z, z + 0.05, FRAME, "flr");
}

/** A hole in a wall with a window or a sliding door in it. The wall around it is `pierced`. */
export function glazed(w: MotelWriter, x0: number, x1: number, y0: number, y1: number, z: number, panes = 2, use?: Room): void {
  const deep = 0.1;
  reveal(w, x0, x1, y0, y1, z, deep, WHITE);
  const step = (x1 - x0) / panes;
  frame(w, x0, x1, y0, y1, z - deep, Array.from({ length: panes - 1 }, (_, i) => x0 + (i + 1) * step));
  pane(w, x0, x1, y0, y1, z - deep, use);
  if (y0 > 0.3) w.box(x0 - 0.05, x1 + 0.05, y0 - 0.06, y0, z, z + 0.06, WHITE, "ftulr");
}

/** A cooler in the wall under a window. */
export function cooler(w: MotelWriter, x: number, y: number, z: number): void {
  w.box(x, x + 0.72, y, y + 0.44, z, z + 0.16, FRAME, "lrtu");
  w.quad([x, y, z + 0.16, x + 0.72, y, z + 0.16, x + 0.72, y + 0.44, z + 0.16, x, y + 0.44, z + 0.16], [0, 0, 1], GRILLE, [0, 0, 0.72, 0, 0.72, 0.44, 0, 0.44]);
}

/** A flush door with its frame. Its picture is drawn on it: a small window, a knob, a plate at its foot. */
export function door(w: MotelWriter, x: number, z: number, of: Paint, number: string | null, style: number, wide = 0.92, high = 2.12): void {
  const f = 0.06;
  w.box(x - f, x, 0, high + f, z, z + 0.03, WHITE, "fl");
  w.box(x + wide, x + wide + f, 0, high + f, z, z + 0.03, WHITE, "fr");
  w.box(x, x + wide, high, high + f, z, z + 0.03, WHITE, "ftu");
  w.quad([x, 0, z + 0.008, x + wide, 0, z + 0.008, x + wide, high, z + 0.008, x, high, z + 0.008], [0, 0, 1], { ...of, code: style, seed: w.rnd() }, [0, 0, wide, 0, wide, high, 0, high]);
  // The knob, and a mat before the door.
  w.ball(x + 0.09, 1.0, z + 0.06, 0.034, STEEL, 7, 4);
  w.box(x + 0.08, x + wide - 0.08, 0.004, 0.02, z + 0.1, z + 0.58, RUBBER, "ftlrb");
  if (number) label(w, number, x + wide + 0.1, 1.5, z + 0.022, 0.3, SIGN);
}

/** A round lamp on the wall, on a small plate. */
export function wallGlobe(w: MotelWriter, x: number, y: number, z: number): void {
  w.box(x - 0.045, x + 0.045, y - 0.08, y + 0.08, z, z + 0.03, ALU, "flrtu");
  w.ball(x, y + 0.02, z + 0.14, 0.11, GLOBE, 10, 7);
}

/** A round lamp under a slab, with thin rays around it. */
export function ceilingStar(w: MotelWriter, x: number, y: number, z: number, rays = true): void {
  w.ball(x, y - 0.1, z, 0.09, GLOBE, 9, 6);
  if (!rays) return;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * Math.PI * 2;
    const long = k % 2 ? 0.2 : 0.27;
    w.tube([[x + Math.cos(a) * 0.07, y - 0.045, z + Math.sin(a) * 0.07], [x + Math.cos(a) * long, y - 0.03, z + Math.sin(a) * long]], 0.007, 3, SUN);
  }
}

/** Height of a rail over its floor. */
const RAIL = 1.06;
/** A rail with one wide panel in each length. The gaps are drawn, but the drone meets one closed wall. */
export function rail(w: MotelWriter, x0: number, x1: number, y: number, z: number, panels: readonly Paint[]): void {
  const step = (x1 - x0) / panels.length;
  for (let i = 0; i <= panels.length; i++) w.box(x0 + i * step - 0.022, x0 + i * step + 0.022, y, y + RAIL - 0.03, z - 0.022, z + 0.022, STEEL, "fblr");
  w.box(x0 - 0.03, x1 + 0.03, y + RAIL - 0.045, y + RAIL, z - 0.034, z + 0.034, STEEL, "fblrtu");
  panels.forEach((of, i) => {
    const [a, b] = [x0 + i * step + 0.045, x0 + (i + 1) * step - 0.045];
    w.box(a, b, y + 0.1, y + RAIL - 0.12, z - 0.012, z + 0.012, of, "fblrtu");
    for (const h of [0.2, 0.84]) for (const x of [a + 0.09, b - 0.09]) w.box(x - 0.014, x + 0.014, y + h - 0.014, y + h + 0.014, z + 0.012, z + 0.018, STEEL, "f");
  });
  w.solid(x0 - 0.03, x1 + 0.03, y - 0.02, y + RAIL, z - 0.034, z + 0.034);
}

/** A round planter on a foot. What grows in it comes from the plants of the garden. */
export function pot(w: MotelWriter, x: number, y: number, z: number, size: number, of: Paint = POT): void {
  w.lathe(x, y, z, [[size * 0.5, 0], [size * 0.8, size * 0.35], [size, size * 1.05], [size * 0.88, size * 1.05], [size * 0.8, size * 0.9], [0, size * 0.92]], 12, of);
  w.solid(x - size * 0.9, x + size * 0.9, y, y + size, z - size * 0.9, z + size * 0.9);
}

/** Leaves like swords that grow from one place. */
export function swords(w: MotelWriter, x: number, y: number, z: number, r: number, leaves: number, of: Paint): void {
  const start = w.rnd() * 6;
  for (let i = 0; i < leaves; i++) {
    const t = i / leaves;
    const turn = start + i * 2.4;
    const rise = 0.4 + t * 1.05;
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const [o, u] = [Math.cos(rise) * r * (1 - t * 0.35), Math.sin(rise) * r * (1 - t * 0.25)];
    const wide = r * 0.1;
    const at = (along: number, side: number, up: number): P3 => [x + c * o * along - s * side, y + u * along + up, z + s * o * along + c * side];
    const [root, l, tip, m] = [at(0.05, 0, -0.01), at(0.45, wide, wide * 0.5), at(1, 0, 0), at(0.45, -wide, wide * 0.5)];
    w.quad([...root, ...l, ...tip, ...m], [-c * u, o, -s * u], of);
    w.quad([...root, ...m, ...tip, ...l], [c * u, -o * 0.3, s * u], of);
  }
}

/** A metal lawn chair: a shell with rounded back on one bent tube. It looks along +out. */
export function shellChair(w: MotelWriter, x: number, y: number, z: number, turn: number, of: Paint): void {
  w.at(x, y, z, turn, () => {
    const rows: readonly (readonly [out: number, high: number, half: number])[] = [[0.27, 0.4, 0.21], [0.02, 0.355, 0.26], [-0.2, 0.4, 0.27], [-0.29, 0.62, 0.27], [-0.35, 0.82, 0.2], [-0.37, 0.89, 0.1]];
    const p = ([out, high, half]: (typeof rows)[number], side: number, lift: number): P3 => [side * half, high + 0.035 * side * side + lift, out + (high > 0.5 ? 0.05 * side * side : 0)];
    for (let i = 0; i + 1 < rows.length; i++)
      for (const [s0, s1] of [[-1, 0], [0, 1]]) {
        w.face(p(rows[i], s0, 0), p(rows[i], s1, 0), p(rows[i + 1], s1, 0), p(rows[i + 1], s0, 0), of);
        w.face(p(rows[i], s1, -0.012), p(rows[i], s0, -0.012), p(rows[i + 1], s0, -0.012), p(rows[i + 1], s1, -0.012), of);
      }
    for (const s of [-1, 1]) w.tube([[s * 0.27, 0.62, -0.24], [s * 0.3, 0.6, 0.22], [s * 0.28, 0.02, 0.26], [s * 0.27, 0.02, -0.3]], 0.014, 5, STEEL);
    w.solid(-0.28, 0.28, 0, 0.42, -0.28, 0.28);
    w.solid(-0.26, 0.26, 0.42, 0.88, -0.38, -0.24);
  });
}

/** A round table on one foot. */
export function table(w: MotelWriter, x: number, y: number, z: number, r: number, high: number, of: Paint): void {
  w.lathe(x, y, z, [[r * 0.55, 0], [r * 0.5, 0.03], [0.03, 0.05], [0.03, high - 0.03], [r, high - 0.03], [r, high], [0, high]], 12, of);
  w.solid(x - r * 0.85, x + r * 0.85, y, y + high, z - r * 0.85, z + r * 0.85);
}

/** A chair to lie on: straps of cloth on a frame, some with a towel. It looks along +out. */
export function lounger(w: MotelWriter, x: number, y: number, z: number, turn: number, of: Paint, towel: Paint | null): void {
  w.at(x, y, z, turn, () => {
    const strips = 9;
    const top = (t: number): P3 => (t < 0.62 ? [0, 0.32, 0.95 - t * 2.1] : [0, 0.32 + (t - 0.62) * 1.35, 0.95 - 0.62 * 2.1 - (t - 0.62) * 1.45]);
    for (let i = 0; i < strips; i++) {
      const [a, b] = [top(i / strips), top((i + 0.86) / strips)];
      const cloth = i % 2 ? WHITE : of;
      w.face([-0.29, a[1], a[2]], [0.29, a[1], a[2]], [0.29, b[1], b[2]], [-0.29, b[1], b[2]], cloth);
      w.face([0.29, a[1] - 0.01, a[2]], [-0.29, a[1] - 0.01, a[2]], [-0.29, b[1] - 0.01, b[2]], [0.29, b[1] - 0.01, b[2]], cloth);
    }
    const [foot, bend, head] = [top(0), top(0.62), top(1)];
    for (const s of [-1, 1]) {
      w.tube([[s * 0.31, foot[1], foot[2] + 0.03], [s * 0.31, bend[1], bend[2]], [s * 0.31, head[1], head[2]]], 0.016, 5, STEEL);
      for (const out of [0.75, -0.42]) w.tube([[s * 0.31, 0.32, out], [s * 0.33, 0, out + 0.06]], 0.014, 5, STEEL);
    }
    w.tube([[-0.31, foot[1], foot[2] + 0.03], [0.31, foot[1], foot[2] + 0.03]], 0.016, 5, STEEL);
    if (towel) {
      w.face([-0.22, 0.345, 0.5], [0.24, 0.345, 0.46], [0.22, 0.345, -0.32], [-0.24, 0.345, -0.28], towel);
      w.face([-0.24, 0.345, -0.28], [0.22, 0.345, -0.32], [0.2, 0.66, -0.68], [-0.23, 0.66, -0.66], towel);
    }
    w.solid(-0.33, 0.33, 0, 0.34, -0.42, 0.98);
    w.solid(-0.33, 0.33, 0, 0.85, -0.95, -0.42);
  });
}

/** A round shade of eight cloths, every second one white, with a table on its pole. */
export function parasol(w: MotelWriter, x: number, y: number, z: number, r: number, of: Paint): void {
  const high = 2.3;
  w.tube([[x, y, z], [x, y + high + 0.62, z]], 0.026, 6, STEEL);
  const cloth = (k: number): Paint => (k % 2 ? WHITE : of);
  // The cloth hangs a little between its ribs, and a frill runs around its edge.
  w.lathe(x, y + high, z, [[r, 0], [r * 0.52, 0.36], [0.03, 0.56]], 16, (k) => cloth(k >> 1));
  w.lathe(x, y + high, z, [[0.03, 0.54], [r * 0.52, 0.34], [r - 0.01, -0.01]], 16, (k) => cloth(k >> 1));
  w.lathe(x, y + high, z, [[r + 0.004, -0.17], [r, 0]], 16, (k) => cloth(k >> 1));
  w.lathe(x, y + high, z, [[r - 0.01, 0], [r - 0.004, -0.17]], 16, (k) => cloth(k >> 1));
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    w.tube([[x + Math.cos(a) * 0.04, y + high + 0.5, z + Math.sin(a) * 0.04], [x + Math.cos(a) * r * 0.97, y + high - 0.02, z + Math.sin(a) * r * 0.97]], 0.008, 3, STEEL);
  }
  w.ball(x, y + high + 0.66, z, 0.05, of, 7, 5);
  w.lathe(x, y, z, [[0.3, 0], [0.24, 0.09], [0, 0.1]], 10, DARK);
  w.solid(x - 0.05, x + 0.05, y, y + high + 0.5, z - 0.05, z + 0.05);
  const at = (k: number, size: number, up: number): P3 => [x + Math.cos((k / 8) * Math.PI * 2) * size, y + high + up, z + Math.sin((k / 8) * Math.PI * 2) * size];
  for (let k = 0; k < 8; k++) {
    w.sheet(at(k, r, 0), at(k + 1, r, 0), at(k + 1, 0.02, 0.56), at(k, 0.02, 0.56));
    w.sheet(at(k, r, -0.17), at(k + 1, r, -0.17), at(k + 1, r, 0), at(k, r, 0));
  }
}

/** White beams on four slim posts. */
export function pergola(w: MotelWriter, x0: number, x1: number, y: number, z0: number, z1: number): void {
  for (const x of [x0 + 0.05, x1 - 0.05]) for (const z of [z0 + 0.05, z1 - 0.05]) w.block(x - 0.045, x + 0.045, y, y + 2.35, z - 0.045, z + 0.045, WHITE, "fblr");
  for (const z of [z0 + 0.05, z1 - 0.05]) w.box(x0 - 0.3, x1 + 0.3, y + 2.35, y + 2.5, z - 0.045, z + 0.045, WHITE, "fblrtu");
  for (let x = x0 - 0.2; x < x1 + 0.25; x += 0.36) w.box(x - 0.03, x + 0.03, y + 2.5, y + 2.62, z0 - 0.35, z1 + 0.35, WHITE, "fblrtu");
  w.solid(x0 - 0.3, x1 + 0.3, y + 2.35, y + 2.62, z0 - 0.35, z1 + 0.35);
}

/** Two or three round lamps on one slim post, at different heights. */
export function gardenLamp(w: MotelWriter, x: number, y: number, z: number, turn: number): void {
  w.at(x, y, z, turn, () => {
    w.lathe(0, 0, 0, [[0.13, 0], [0.11, 0.05], [0.035, 0.09]], 8, STEEL);
    w.tube([[0, 0.05, 0], [0, 2.35, 0]], 0.035, 8, STEEL);
    w.ball(0, 2.5, 0, 0.17, GLOBE, 14, 9);
    for (const [dx, dy, r] of [[0.34, 2.0, 0.12], [-0.3, 1.66, 0.1]] as const) {
      w.tube([[0, dy - 0.25, 0], [dx * 0.8, dy - 0.2, 0], [dx, dy - r, 0]], 0.016, 5, STEEL);
      w.ball(dx, dy, 0, r, GLOBE, 10, 7);
    }
    w.solid(-0.08, 0.08, 0, 1.5, -0.08, 0.08);
    w.solid(-0.42, 0.46, 1.5, 2.68, -0.15, 0.15);
  });
}

/** A machine that sells cold things, lit from inside. It looks along +out. */
export function machine(w: MotelWriter, x: number, y: number, z: number, word: string, of: Paint): void {
  w.block(x, x + 0.95, y, y + 1.85, z, z + 0.72, of, "flrt");
  w.box(x + 0.06, x + 0.89, y + 1.32, y + 1.76, z + 0.72, z + 0.74, WHITE, "flrtu");
  label(w, word, x + 0.075, y + 1.345, z + 0.745, 0.8, LIT_SIGN);
  w.box(x + 0.12, x + 0.83, y + 0.55, y + 1.2, z + 0.72, z + 0.75, DARK, "flrtu");
  for (let k = 0; k < 4; k++) w.ball(x + 0.23 + k * 0.165, y + 0.88, z + 0.76, 0.05, [CORAL, SUN, TEAL, MIST][k], 8, 5);
}

export type BalconyLook = { panels: readonly Paint[]; lit: boolean; chair: Paint | null; planter: boolean };

/** A balcony before a wall at `z`, from its slab to what stands on it. */
export function balcony(w: MotelWriter, x0: number, x1: number, y: number, z: number, deep: number, { panels, lit, chair, planter }: BalconyLook): void {
  const edge = z + deep;
  w.block(x0, x1, y - 0.2, y, z, edge, WHITE, "flrtu", TERRAZZO, AQUA);
  w.box(x0 + 0.05, x1 - 0.05, y - 0.235, y - 0.2, z, edge - 0.05, MIST, "flr");
  w.on(y, () => {
    const [l, r, out] = [x0 + 0.1, x1 - 0.1, edge - 0.08];
    rail(w, l, r, y, out, panels);
    w.at(l, y, out, 3, () => rail(w, 0.04 - deep + 0.06, -0.04, 0, 0, [MIST]));
    w.at(r, y, out, 1, () => rail(w, 0.04, deep - 0.1, 0, 0, [MIST]));
    if (planter) {
      pot(w, l + 0.36, y, z + 0.42, 0.2, w.rnd() < 0.5 ? POT : SUN);
      swords(w, l + 0.36, y + 0.18, z + 0.42, 0.55, 16, paint("#6d8f76", 0.2));
    }
    if (chair) shellChair(w, (x0 + x1) / 2 + 0.75, y, z + 0.62, (w.rnd() - 0.5) * 0.7, chair);
  });
  if (lit) ceilingStar(w, (x0 + x1) / 2, y + 2.64, z + 0.68);
}

/** A flat roof that floats: a thin white plate with a pale underside, on a set-back band. */
export function floatingRoof(w: MotelWriter, x0: number, x1: number, y: number, z0: number, z1: number, thick = 0.2): void {
  w.block(x0, x1, y, y + thick, z0, z1, WHITE, "fblrtu", COATED, AQUA);
  // The edge that keeps the gravel on.
  const rim = 0.07;
  for (const [a, b, c, d] of [[x0, x1, z1 - rim, z1], [x0, x1, z0, z0 + rim], [x0, x0 + rim, z0 + rim, z1 - rim], [x1 - rim, x1, z0 + rim, z1 - rim]]) w.box(a, b, y + thick, y + thick + 0.06, c, d, ALU, "fblrt");
}

/** A roof of folds that run out over the front, low lines at both ends. The high lines reach farther out. It stops the drone. */
export function foldedRoof(w: MotelWriter, x0: number, x1: number, folds: number, low: number, high: number, z0: number, z1: number, thick: number, flare: number, top: Paint = WHITE): void {
  const half = (x1 - x0) / folds / 2;
  for (let i = 0; i < folds * 2; i++) {
    const up = i % 2 === 0;
    const [xa, xb] = [x0 + i * half, x0 + (i + 1) * half];
    const [ya, yb] = up ? [low, high] : [high, low];
    const [fa, fb] = up ? [z1, z1 + flare] : [z1 + flare, z1];
    w.plate([xa, ya, fa], [xa, ya, z0], [xb, yb, fb], [xb, yb, z0], thick, top, AQUA, WHITE, (i === 0 ? "a" : "") + (i === folds * 2 - 1 ? "b" : ""));
  }
}

/** Neon along the front edge of a folded roof. */
export function foldLight(w: MotelWriter, x0: number, x1: number, folds: number, low: number, high: number, z1: number, thick: number, flare: number, of: Paint): void {
  const half = (x1 - x0) / folds / 2;
  const at = (i: number): P3 => [x0 + i * half, (i % 2 ? high : low) - thick / 2, z1 + (i % 2 ? flare : 0) + 0.035];
  for (let i = 0; i < folds * 2; i++) w.tube([at(i), at(i + 1)], 0.026, 6, of);
}

/** Bands of breeze blocks with a slab line at each floor. `blocks` across. */
export function screenWall(w: MotelWriter, blocks: number, floors: number, storey: number, use: number): void {
  const wide = blocks * BLOCK;
  const band = storey - 9 * BLOCK;
  for (let j = 0; j < floors; j++) {
    const y = j * storey;
    w.box(0, wide, y, y + band, -0.02, 0.05, WHITE, "ftu");
    w.breeze(0, wide, y + band, y + storey, 0, { ...SCREEN, use, seed: (j * 0.37 + 0.11) % 1 });
  }
}

/** A machine for cold air on a roof, with its fan. */
export function roofCooler(w: MotelWriter, x: number, y: number, z: number, turn: number): void {
  w.at(x, y, z, turn, () => {
    const [a, b] = [0.75, 0.55];
    w.box(-a + 0.1, a - 0.1, 0, 0.14, -b + 0.1, b - 0.1, DARK, "fblr");
    w.box(-a, a, 0.14, 1.05, -b, b, GRILLE, "fblr");
    w.box(-a - 0.02, a + 0.02, 1.05, 1.11, -b - 0.02, b + 0.02, FRAME, "fblrt");
    w.lathe(0, 1.11, 0, [[0.38, 0], [0.38, 0.09], [0.34, 0.09], [0.34, 0.02], [0, 0.02]], 14, (k) => (k % 2 ? ALU : DARK));
    w.solid(-a, a, 0, 1.15, -b, b);
  });
}
