import { Color } from "three";
import { ALL, NO_LAMP, PART, Side, type HouseWriter, type Lamp, type Look, type Room } from "./house-writer.ts";
import { Plants } from "./house-plants.ts";
import { FLOORS_DOWN, STOREY } from "./layout.ts";

/** The pieces that our house and its neighbours are put together from: windows, loggias, railings, terraces. */

/** Top of the floor `j`, counted from the balcony's own floor, and the ceiling over it. */
export const floorAt = (j: number): number => -0.02 + j * STOREY;
export const SLAB = 0.215;
export const ceilingAt = (j: number): number => floorAt(j + 1) - SLAB;
export const GROUND = -FLOORS_DOWN;

export const BONE = new Color("#ccba9b");
export const SAND = new Color("#b69672");
export const CLAY = new Color("#97745a");
export const STONE = new Color(1, 1, 1);
export const BRONZE = new Color(0.06, 0.042, 0.031);
export const DARK = new Color(0.03, 0.025, 0.022);
export const CEDAR = new Color(0.32, 0.18, 0.098);
export const PAVER = new Color("#b9a78d");
export const GRAVEL = new Color("#a88c6c");
const LINEN = new Color(0.52, 0.47, 0.39);
const RUST = new Color(0.4, 0.13, 0.055);
const POTS = [new Color("#8d5a40"), new Color("#4b443d"), new Color("#b7a88f")];

/** Watts of the round lamp in a loggia's ceiling. */
const LOGGIA_WATTS = 26;
/** Plants on floors above this have single leaves, because the drone comes near them. */
const CLOSE_Y = -3.3;
/** Behind this stand the houses that show from far away only: soft plants will do there. */
const BEHIND_Z = -20;

export type Bay = {
  u0: number;
  u1: number;
  kind: "loggia" | "window" | "slot" | "door" | "blank";
  deep?: number;
  /** Bronze plates around a window that shade it. */
  hood?: number;
  /** What stands at the edge of a loggia. */
  edge?: "planter" | "rail" | "none";
  /** Who is behind it, if not left to chance: see `use` in house-writer.ts. */
  use?: number;
  /** From where to where a sliding screen of slats stands before it, as shares of its width. */
  screen?: readonly [number, number];
};

export const plain = (color: Color, lamp: Lamp = NO_LAMP): Look => ({ part: PART.plain, color, lamp });
export const stucco = (color: Color, lamp: Lamp = NO_LAMP, glow = 0): Look => ({ part: PART.stucco, color, lamp, glow });
export const stone = (lamp: Lamp = NO_LAMP, glow = 0): Look => ({ part: PART.stone, color: STONE, lamp, glow });
export const slats = (color: Color, use: 0 | 1 | 2, lamp: Lamp = NO_LAMP): Look => ({ part: PART.slats, color, use, lamp });
export const paving = (color: Color, lamp: Lamp = NO_LAMP, glow = 0): Look => ({ part: PART.paving, color, lamp, glow });

export class HouseKit {
  readonly w: HouseWriter;
  readonly plants: Plants;

  constructor(w: HouseWriter) {
    this.w = w;
    this.plants = new Plants(w);
  }

  protected rnd(): number {
    return this.w.rnd();
  }

  /** What goes on behind a pane: see `use` in house-writer.ts. */
  protected someone(): number {
    const pick = this.rnd();
    return pick < 0.32 ? 0 : pick < 0.74 ? 1 : pick < 0.92 ? 2 : 3;
  }

  /** Glass from floor to ceiling, or in a window, with its frame. `cells` counts from the middle of the room and its floor. */
  protected glazing(s: Side, u0: number, u1: number, y0: number, y1: number, out: number, floor: number, use: number, near: boolean, bars: number, lamp: Lamp = NO_LAMP, room?: Room): void {
    const middle = (u0 + u1) / 2 + (this.rnd() - 0.5) * 0.5;
    const half = Math.max((u1 - u0) / 2 + 0.45, 1.7);
    const size = room ?? { half, tall: STOREY - SLAB, deep: 3.6 + this.rnd() * 1.6 };
    s.face(u0, u1, y0, y1, out, { part: PART.pane, color: DARK, seed: this.rnd(), use }, [u0 - middle, y0 - floor, u1 - middle, y0 - floor, u1 - middle, y1 - floor, u0 - middle, y1 - floor], size);
    const [f, deep] = [0.05, near ? 0.05 : 0.035];
    const look = plain(BRONZE, lamp);
    s.box(u0, u1, y0, y0 + f, out, out + deep, look, false);
    s.box(u0, u1, y1 - f, y1, out, out + deep, look, false);
    for (let i = 0; i <= bars; i++) {
      const u = u0 + ((u1 - u0) * i) / bars;
      const a = Math.max(u0, Math.min(u1 - f, u - f / 2));
      s.box(a, a + f, y0 + f, y1 - f, out, out + deep + (i % 2 ? 0.02 : 0), look, false);
    }
  }

  protected window(s: Side, u0: number, u1: number, y0: number, y1: number, floor: number, wall: Look, near: boolean, hood = 0, deep = 0.24): void {
    const isDoor = y0 < floor + 0.1;
    s.reveal(u0, u1, y0, y1, deep, wall);
    this.glazing(s, u0, u1, y0, y1, -deep, floor, this.someone(), near, Math.max(1, Math.round((u1 - u0) / 1.15)));
    s.shade(u0, u1, y0, y1, -1.7, -deep);
    if (hood > 0) {
      const look = plain(BRONZE);
      s.box(u0 - 0.05, u1 + 0.05, y1, y1 + 0.05, 0, hood, look);
      s.box(u0 - 0.05, u0, y0 - 0.05, y1, 0, hood * 0.62, look);
      s.box(u1, u1 + 0.05, y0 - 0.05, y1, 0, hood * 0.62, look);
      if (!isDoor) s.box(u0, u1, y0 - 0.05, y0, 0, 0.1, look);
    } else if (!isDoor) s.box(u0 - 0.04, u1 + 0.04, y0 - 0.06, y0, 0, 0.055, stone());
  }

  /** Posts, a flat handrail, and bars between them. */
  protected railing(s: Side, u0: number, u1: number, y: number, out: number, near: boolean, from = 0.1, lamp: Lamp = NO_LAMP): void {
    const look = plain(BRONZE, lamp);
    const top = y + 1.065;
    s.box(u0, u1, top - 0.02, top + (near ? 0 : 0.02), out - 0.03, out + 0.03, look, true, true);
    const posts = Math.max(1, Math.round((u1 - u0) / 1.35));
    for (let i = 0; i <= posts; i++) {
      const u = u0 + 0.02 + ((u1 - u0 - 0.04) * i) / posts;
      s.box(u - 0.02, u + 0.02, y + from - 0.08, top - 0.02, out - 0.008, out + 0.008, look, false, true);
    }
    const bars = near ? Math.max(2, Math.round((0.98 - from) / 0.118)) : Math.max(1, Math.round((0.98 - from) / 0.3));
    const thick = near ? 0.0045 : 0.012;
    for (let i = 0; i < bars; i++) {
      const v = y + from + ((0.98 - from) * i) / bars;
      s.box(u0, u1, v - thick, v + thick, out - thick, out + thick, look, false, true);
    }
  }

  /** A trough with what grows in it. `over` lets some of it hang down before the trough. */
  protected trough(s: Side, u0: number, u1: number, y: number, o0: number, o1: number, high: number, look: Look, over: number, near: boolean, blooms = 0): void {
    s.box(u0, u1, y, y + high, o0, o1, look, true, true, true);
    const lamp = look.lamp ?? NO_LAMP;
    const mid = (o0 + o1) / 2;
    const close = near && y > CLOSE_Y;
    s.box(u0 + 0.03, u1 - 0.03, y + high, y + high + 0.008, o0 + 0.03, o1 - 0.03, plain(new Color(0.1, 0.07, 0.045), lamp), false, true, true);
    for (let u = u0 + 0.24; u < u1 - 0.16; ) {
      const [x, py, z] = s.at(u, y + high, mid);
      const dice = z < BEHIND_Z ? 1 : this.rnd();
      if (dice < 0.42) {
        const r = 0.24 + this.rnd() * 0.12;
        this.plants.agave(x, py - 0.01, z, r, lamp, dice < 0.13);
        u += r * 2 + 0.06;
      } else if (dice < 0.52) {
        this.plants.barrel(x, py - 0.02, z, 0.13 + this.rnd() * 0.05, lamp, close);
        u += 0.42;
      } else {
        const [r, tall, bloom] = [0.17 + this.rnd() * 0.08, 0.26 + this.rnd() * 0.3, this.rnd() < blooms];
        if (z < BEHIND_Z) this.plants.tuft(x, py - 0.02, z, r, tall, lamp, bloom);
        else this.plants.bush(x, py - 0.02, z, r, tall, lamp, bloom ? 0.8 : 0, close);
        u += 0.3;
      }
    }
    if (over > 0) {
      const [a, , z] = s.at(u0 + 0.05, 0, o1);
      const [b] = s.at(u1 - 0.05, 0, o1);
      if (Math.abs(a - b) < 0.1) return;
      if (z < BEHIND_Z) this.plants.trailing(Math.min(a, b), Math.max(a, b), y + high, z, over, lamp, blooms);
      else this.plants.strands(Math.min(a, b), Math.max(a, b), y + high, z, over, lamp, blooms, close);
    }
  }

  protected pot(x: number, y: number, z: number, r: number, lamp: Lamp, tall = 0): void {
    const color = POTS[Math.floor(this.rnd() * POTS.length)];
    this.w.drum(x, z, y, y + r * 1.7, r * 0.72, r, 12, plain(color, lamp), true);
    const bloom = this.rnd() < 0.3;
    if (tall > 0) this.plants.bush(x, y + r * 1.6, z, r * 1.25, tall, lamp, bloom ? 0.6 : 0, y > CLOSE_Y);
    else this.plants.agave(x, y + r * 1.65, z, r * 1.7, lamp, this.rnd() < 0.4);
  }

  /** A low chair with cushions that looks toward `turn` quarters of a circle from +Z. */
  protected lounger(x: number, y: number, z: number, long: number, lamp: Lamp, rust = false): void {
    const { w } = this;
    const [a, b] = [x - long / 2, x + long / 2];
    const upright = { ...ALL, under: false };
    w.box(a + 0.06, b - 0.06, y, y + 0.1, z - 0.28, z + 0.28, plain(DARK, lamp), { ...ALL, top: false, under: false });
    w.box(a, b, y + 0.1, y + 0.2, z - 0.36, z + 0.36, plain(CEDAR, lamp));
    w.box(a + 0.04, b - 0.04, y + 0.2, y + 0.36, z - 0.3, z + 0.35, plain(LINEN, lamp), upright);
    w.box(a + 0.045, b - 0.045, y + 0.2, y + 0.72, z - 0.38, z - 0.22, plain(LINEN, lamp), upright);
    if (rust) w.box(a + 0.1, a + 0.48, y + 0.38, y + 0.7, z - 0.22, z - 0.1, plain(RUST, lamp));
  }

  /** A chair at a table; `way` is 1 where its back is on the side of +Z. */
  protected chair(x: number, y: number, z: number, way: 1 | -1, lamp: Lamp): void {
    const { w } = this;
    const [seat, steel] = [plain(CEDAR, lamp), plain(BRONZE, lamp)];
    const back = z + way * 0.19;
    w.box(x - 0.21, x + 0.21, y + 0.42, y + 0.45, z - 0.2, z + 0.2, seat);
    w.box(x - 0.21, x + 0.21, y + 0.56, y + 0.82, back - 0.012, back + 0.012, seat);
    for (const side of [-0.19, 0.19]) {
      w.box(x + side - 0.012, x + side + 0.012, y, y + 0.42, z - way * 0.17 - 0.012, z - way * 0.17 + 0.012, steel, { ...ALL, under: false });
      w.box(x + side - 0.012, x + side + 0.012, y, y + 0.8, back - way * 0.026 - 0.012, back - way * 0.026 + 0.012, steel, { ...ALL, under: false });
    }
  }

  /** A deep outdoor room with glass at its back, a lamp in its ceiling, and something green at its edge. */
  protected loggia(s: Side, bay: Bay, j: number, wall: Look, near: boolean, open: { left?: boolean; right?: boolean } = {}): void {
    const { u0, u1, deep = 1.6, edge = "planter", screen } = bay;
    const [y0, y1] = [floorAt(j), ceilingAt(j)];
    const { w } = this;
    const use = bay.use ?? this.someone();
    const [lx, ly, lz] = s.at((u0 + u1) / 2, y1 - 0.05, -deep * 0.42);
    const lit = use === 0 ? this.rnd() < 0.3 : bay.use !== undefined || this.rnd() < 0.85;
    const lamp: Lamp = [lx, ly, lz, lit ? LOGGIA_WATTS : 0];
    const glow = use === 0 ? 0 : use === 3 ? 0.35 : 0.8;
    const inner = stucco(wall.part === PART.stone ? BONE : wall.color, lamp, glow * 0.25);
    const floor = paving(PAVER, lamp, glow);
    const ceiling = slats(CEDAR, 2, lamp);
    // The sides; an open corner keeps only the piece beside the glass.
    const side = (u: number, n: 1 | -1, isOpen?: boolean): void => {
      const front = isOpen ? -deep + 0.25 : 0;
      const [p, q] = n === 1 ? [-deep, front] : [front, -deep];
      const corners = [s.at(u, y0, p), s.at(u, y0, q), s.at(u, y1, q), s.at(u, y1, p)].flat();
      const [ax, , az] = s.at(0, 0, 0);
      const [bx, , bz] = s.at(1, 0, 0);
      w.quad(corners, [(bx - ax) * n, 0, (bz - az) * n], inner);
    };
    side(u0, 1, open.left);
    side(u1, -1, open.right);
    w.quad([...s.at(u0, y0, 0), ...s.at(u1, y0, 0), ...s.at(u1, y0, -deep), ...s.at(u0, y0, -deep)], [0, 1, 0], floor);
    w.quad([...s.at(u0, y1, -deep), ...s.at(u1, y1, -deep), ...s.at(u1, y1, 0), ...s.at(u0, y1, 0)], [0, -1, 0], ceiling);

    const wide = u1 - u0;
    const solid = wide > 3 ? wide * (0.2 + this.rnd() * 0.12) : 0;
    const atLeft = this.rnd() < 0.5;
    const [g0, g1] = atLeft ? [u0 + solid, u1 - 0.04] : [u0 + 0.04, u1 - solid];
    const head = y0 + 2.38;
    s.face(u0, u1, head, y1, -deep, inner);
    s.face(u0, g0, y0, head, -deep, inner);
    s.face(g1, u1, y0, head, -deep, inner);
    this.glazing(s, g0, g1, y0 + 0.02, head, -deep, y0, use, near, Math.max(2, Math.round((g1 - g0) / 1.15)), lamp);
    // The lamp: a small ring in the ceiling, and a sconce on the plain piece of wall.
    const [a, b] = [(u0 + u1) / 2 - 0.07, (u0 + u1) / 2 + 0.07];
    s.box(a - 0.02, b + 0.02, y1 - 0.02, y1, -deep * 0.42 - 0.09, -deep * 0.42 + 0.09, plain(BRONZE, NO_LAMP), false, true);
    w.quad([...s.at(a, y1 - 0.022, -deep * 0.42 - 0.07), ...s.at(b, y1 - 0.022, -deep * 0.42 - 0.07), ...s.at(b, y1 - 0.022, -deep * 0.42 + 0.07), ...s.at(a, y1 - 0.022, -deep * 0.42 + 0.07)], [0, -1, 0], {
      part: PART.lamp,
      color: new Color(1, 0.66, 0.34),
      use: lit ? 1 : 0,
    });
    if (deep > 1.2) {
      const at = (u: number, o: number): readonly [number, number, number] => s.at(u, y0, o);
      const [x, , z] = at(atLeft ? u0 + solid * 0.55 : u1 - solid * 0.55, -deep + 0.62);
      if (this.rnd() < 0.7 && solid > 0.8) this.lounger(x, y0, z, 0.8, lamp, true);
      else this.pot(x, y0, z, 0.2, lamp, 0.8);
    }

    if (screen) {
      const [p, q] = [u0 + wide * screen[0], u0 + wide * screen[1]];
      s.box(p + 0.04, q - 0.04, y0 + 0.035, y1 - 0.055, -0.13, -0.07, slats(CEDAR, 0, lamp), true, true);
      for (const u of [p, q - 0.05]) s.box(u, u + 0.05, y0 + 0.03, y1 - 0.05, -0.14, -0.055, plain(BRONZE, lamp), false, true);
      s.box(u0, u1, y1 - 0.06, y1, -0.15, -0.05, plain(BRONZE, lamp), false, true);
    }
    if (edge === "none") return;
    if (edge === "planter") {
      const long = wide > 3.6 ? wide * (0.45 + this.rnd() * 0.25) : wide - 0.04;
      const from = this.rnd() < 0.5 ? u0 + 0.02 : u1 - 0.02 - long;
      this.trough(s, from, from + long, y0, -0.42, -0.03, 0.46, near ? stone(lamp) : stucco(BONE, lamp), 0.34, near, this.rnd() < 0.35 ? 0.6 : 0.05);
      this.railing(s, u0, u1, y0, -0.46, near, 0.1, lamp);
    } else this.railing(s, u0, u1, y0, -0.06, near, 0.1, lamp);
  }

  /** The way through the side of a corner pier, so that a loggia is open on two sides. `x0` and `x1` bound the wall. */
  protected corner(x0: number, x1: number, z0: number, z1: number, j: number, outer: 1 | -1, wall: Look, near: boolean): void {
    const { w } = this;
    const [y0, y1] = [floorAt(j), ceilingAt(j)];
    w.quad([x0, y0, z1, x1, y0, z1, x1, y0, z0, x0, y0, z0], [0, 1, 0], paving(PAVER));
    w.quad([x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1], [0, -1, 0], wall);
    w.quad([x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0], [0, 0, 1], wall);
    const side = outer === 1 ? new Side(w, x1, z1, 1, 0) : new Side(w, x0, z0, -1, 0);
    this.railing(side, 0, z1 - z0, y0, -0.2, near);
  }

  /** The wall of a volume between two floors with everything that is cut into it. */
  protected storeys(s: Side, u0: number, u1: number, from: number, to: number, wall: Look, bays: (j: number) => readonly Bay[], isNear: (j: number) => boolean, thick = 1.6, corners?: { left?: boolean; right?: boolean }): void {
    for (let j = from; j <= to; j++) {
      const near = isNear(j);
      const list = bays(j);
      const floor = floorAt(j);
      const holes = list
        .filter((b) => b.kind !== "blank")
        .map((b): [number, number, number, number] => {
          if (b.kind === "window") return [b.u0, b.u1, floor + 0.82, floor + 2.38];
          if (b.kind === "slot") return [b.u0, b.u1, floor + 0.3, floor + 2.38];
          return [b.u0, b.u1, floor, b.kind === "door" ? floor + 2.38 : ceilingAt(j)];
        });
      s.wall(u0, u1, floor - SLAB, ceilingAt(j), holes, wall, thick);
      list.forEach((b, i) => {
        if (b.kind === "loggia") this.loggia(s, b, j, wall, near, { left: corners?.left && i === 0, right: corners?.right && i === list.length - 1 });
        else if (b.kind !== "blank") {
          const h = holes[list.filter((o) => o.kind !== "blank").indexOf(b)];
          this.window(s, h[0], h[1], h[2], h[3], floor, wall, near, b.hood ?? 0, b.deep ?? 0.24);
        }
      });
    }
  }

  /** A flat roof with a thin bronze edge that reaches past the walls. */
  protected slimRoof(x0: number, x1: number, y: number, z0: number, z1: number, reach: number, front: number, thick = 0.17): void {
    this.w.box(x0 - reach, x1 + reach, y, y + thick, z0 - reach, z1 + front, plain(BRONZE), { ...ALL, top: false });
    this.w.quad([x0 - reach, y + thick, z1 + front, x1 + reach, y + thick, z1 + front, x1 + reach, y + thick, z0 - reach, x0 - reach, y + thick, z0 - reach], [0, 1, 0], { part: PART.paving, color: new Color("#9c9384"), use: 1 });
  }

  /** Bronze posts with slats over them: shade on a terrace. */
  protected pergola(x0: number, x1: number, z0: number, z1: number, y: number, high: number, lamp: Lamp): void {
    const { w } = this;
    for (const x of [x0, x1 - 0.1]) for (const z of [z0, z1 - 0.1]) w.box(x, x + 0.1, y, y + high, z, z + 0.1, plain(BRONZE, lamp));
    for (const z of [z0, z1 - 0.1]) w.box(x0, x1, y + high, y + high + 0.1, z, z + 0.1, plain(BRONZE, lamp));
    // Lower and farther apart than a carpenter would set them: sun and moon come through in stripes that the picture of the shadows can hold.
    const count = Math.round((x1 - x0) / 0.32);
    for (let i = 0; i < count; i++) {
      const x = x0 + ((i + 0.5) / count) * (x1 - x0);
      w.box(x - 0.04, x + 0.04, y + high + 0.02, y + high + 0.14, z0 - 0.25, z1 + 0.25, plain(CEDAR, lamp));
    }
    this.hanging(lamp[0], y + high + 0.02, lamp[2]);
  }

  /** A small round lamp under a roof whose lower side is at `y`. */
  protected hanging(x: number, y: number, z: number): void {
    this.w.drum(x, z, y - 0.09, y, 0.08, 0.05, 12, plain(BRONZE));
    this.w.box(x - 0.045, x + 0.045, y - 0.1, y - 0.085, z - 0.045, z + 0.045, { part: PART.lamp, color: new Color(1, 0.66, 0.34), use: 1 }, { ...ALL, top: false }, false);
  }
}
