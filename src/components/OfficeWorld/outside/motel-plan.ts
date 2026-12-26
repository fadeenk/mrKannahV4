import { STREET_Y } from "./layout.ts";
import { drawGarden } from "./motel-garden.ts";
import { BASE_Y, CANOPY, FAR_WING, LOBBY, ROOM, SIDE_WING, SIGN, STAIR, STOREY, TALL } from "./motel-layout.ts";
import { label, neonWord, plateLetter, widthOf } from "./motel-letters.ts";
import {
  ALU,
  AQUA,
  balcony,
  BRICK,
  ceilingStar,
  COATED,
  cooler,
  CORAL,
  CREAM,
  DOORS,
  door,
  floatingRoof,
  foldedRoof,
  foldLight,
  glazed,
  GLOBE,
  GRILLE,
  LEDGE,
  lounger,
  machine,
  MIST,
  NEON,
  pane,
  PANELS,
  parasol,
  pergola,
  pot,
  POT,
  rail,
  roofCooler,
  screenWall,
  shellChair,
  STEEL,
  SUN,
  swords,
  TEAL,
  TEAL_BRICK,
  TERRAZZO,
  TILES,
  wallGlobe,
  WHITE,
} from "./motel-pieces.ts";
import { BLOCK, MotelWriter, paint, PART, type Paint } from "./motel-writer.ts";

/** The motel, piece by piece. Between two pieces the page may draw a frame. */

const PLINTH = BASE_Y - STREET_Y;
const LEAF = paint("#6d8f76", 0.2);
/** Behind neon, so that one reads it by day. */
const BOARD = paint("#0f3b40", 0.45);
const SIGN_PLATE = paint("#1a6f73", 0.4, PART.label, { use: 0 });
/** Height of the walls of the two low wings, under their roofs. */
const EAVES = 2 * STOREY - 0.2;

type Wing = { rooms: number; deep: number; wall: Paint; ends: Paint; back: Paint; shift: number; first: number };

export class MotelPlan {
  readonly w = new MotelWriter();

  /** Rooms on two floors behind open galleries, with a coloured door for each. The origin is the lower left corner of the front. */
  private *wing({ rooms, deep, wall, ends, back, shift, first }: Wing): Generator<void> {
    const { w } = this;
    const { wide, gallery } = ROOM;
    const long = rooms * wide;
    w.block(0, long, -PLINTH, 0, 0, gallery + 0.12, WHITE, "flr", TERRAZZO);
    w.quad([0, 0, gallery + 0.12, long, 0, gallery + 0.12, long, 0, 0, 0, 0, 0], [0, 1, 0], TERRAZZO, [0, 0, long, 0, long, gallery, 0, gallery]);
    w.solid(0, long, -PLINTH, EAVES, -deep, 0);
    for (let j = 0; j < 2; j++) {
      const y = j * STOREY;
      const ceiling = y + STOREY - 0.2;
      if (j > 0) {
        w.block(0, long, y - 0.2, y, 0, gallery, WHITE, "flru", TERRAZZO, AQUA);
        w.quad([0, y, gallery, long, y, gallery, long, y, 0, 0, y, 0], [0, 1, 0], TERRAZZO, [0, 0, long, 0, long, gallery, 0, gallery]);
      }
      for (let i = 0; i < rooms; i++) {
        const x = i * wide;
        const n = i + j * 3 + shift;
        const on = w.rnd() < 0.72;
        w.at(x, y, 0, 0, () =>
          w.on(0, () =>
            w.lit(1.72, 2.0, 0.34, on ? 26 : 0, () =>
              w.under(ceiling - y, gallery, () => {
                const [a, b] = [2.08, 3.06];
                w.pierced(0, wide, 0, ceiling - y, 0, wall, [[a, b]], 0.78, 2.14);
                glazed(w, a, b, 0.78, 2.14, 0, 2);
                cooler(w, a + 0.13, 0.16, 0);
                w.solid(a + 0.13, a + 0.85, 0.1, 0.62, 0, 0.16);
                door(w, 0.52, 0, DOORS[n % DOORS.length], `${j + 1}${String(first + i).padStart(2, "0")}`, (n * 5) % 4);
                wallGlobe(w, 1.72, 1.98, 0);
                if (w.rnd() < 0.55) shellChair(w, 1.76, 0, 0.4, 0, [CORAL, SUN, TEAL, WHITE][Math.floor(w.rnd() * 4)]);
                else if (w.rnd() < 0.5) {
                  pot(w, 1.76, 0, 0.24, 0.2, [POT, SUN, CORAL][n % 3]);
                  swords(w, 1.76, 0.17, 0.24, 0.5, 14, LEAF);
                }
                if (j > 0) rail(w, 0.07, wide - 0.07, 0, gallery - 0.1, [PANELS[(n * 3) % 8], PANELS[(n * 3 + 1) % 8]]);
              }),
            ),
          ),
        );
      }
      yield;
      for (let i = 0; i <= rooms; i++) w.block(i * wide - 0.05, i * wide + 0.05, y, ceiling, gallery - 0.3, gallery + 0.05, WHITE, "fblr");
    }
    // The back: baths with small windows, pipes, and the grilles of the coolers.
    w.at(long, 0, -deep, 2, () => {
      // One lamp for two rooms: at the seams the light of both neighbours is the same.
      for (let x = 0; x < long; x += 2 * wide)
        w.lit(x + wide, 2.15, 0.5, 46, () => {
          const to = Math.min(x + 2 * wide, long);
          w.box(x, to, -PLINTH, 0.62, 0, 0, TEAL_BRICK, "f");
          w.box(x, to, 0.62, EAVES, 0, 0, back, "f");
          w.box(x, to, 0.6, 0.66, 0, 0.03, WHITE, "ftu");
          w.box(x, to, STOREY - 0.2, STOREY, 0, 0.05, WHITE, "ftu");
          w.box(x + wide - 0.07, x + wide + 0.07, 2.2, 2.26, 0.09, 0.26, ALU, "flrtu");
          w.ball(x + wide, 2.13, 0.18, 0.07, GLOBE, 7, 5);
        });
      for (let i = 0; i < rooms; i++) {
        const x = i * wide;
        for (let j = 0; j < 2; j++) {
          const y = j * STOREY;
          pane(w, x + 0.7, x + 1.35, y + 1.5, y + 2.05, 0.012, w.rnd() < 0.4 ? 2 : 0);
          for (const [a, b, c, d] of [[0.65, 1.4, 1.44, 1.5], [0.65, 1.4, 2.05, 2.1], [0.65, 0.7, 1.5, 2.05], [1.35, 1.4, 1.5, 2.05]]) w.box(x + a, x + b, y + c, y + d, 0, 0.045, WHITE, "flrtu");
          w.quad([x + 1.9, y + 1.62, 0.02, x + 2.3, y + 1.62, 0.02, x + 2.3, y + 1.92, 0.02, x + 1.9, y + 1.92, 0.02], [0, 0, 1], GRILLE, [0, 0, 0.4, 0, 0.4, 0.3, 0, 0.3]);
        }
        if (i % 2) w.tube([[x, -PLINTH, 0.09], [x, EAVES + 0.1, 0.09]], 0.05, 6, ALU);
      }
    });
    yield;
    this.ends(long, deep, ends);
  }

  /** A wall that closes the end of a wing past the last room, and runs out as far as the gallery. */
  private ends(long: number, deep: number, of: Paint): void {
    const { w } = this;
    w.lit(long + 1.2, 0.3, 0.6, 60, () => w.block(long, long + 0.36, -PLINTH, EAVES + 0.5, -deep - 0.12, ROOM.gallery + 0.5, of, "fblrt"));
    w.box(long - 0.03, long + 0.39, EAVES + 0.5, EAVES + 0.56, -deep - 0.15, ROOM.gallery + 0.53, WHITE);
  }

  private *farWing(): Generator<void> {
    const { w } = this;
    const { x1, front, rooms, deep } = FAR_WING;
    const long = rooms * ROOM.wide;
    // `at` ends before a generator goes on, so each step sets the frame down again.
    yield* this.inFrame(this.wing({ rooms, deep, wall: BRICK, ends: LEDGE, back: CREAM, shift: 0, first: 1 }), x1, BASE_Y, front, 2);
    w.at(x1, BASE_Y, front, 2, () => {
      const [low, high] = [EAVES + 0.12, EAVES + 1.0];
      const [thick, flare, out] = [0.13, 0.55, 2.35];
      foldedRoof(w, -0.02, long, rooms, low, high, -deep - 0.5, out, thick, flare);
      foldLight(w, -0.02, long, rooms, low, high, out, thick, flare, NEON.coral);
      w.box(-0.015, 0.02, -PLINTH, EAVES, -deep, 0, BRICK, "l");
      // Glass closes the front under each fold, and a wall the back.
      for (let i = 0; i < rooms; i++) {
        const [a, b, c] = [i * ROOM.wide, (i + 0.5) * ROOM.wide, (i + 1) * ROOM.wide];
        const top = high - thick;
        w.box(a, c, EAVES, low - thick + 0.02, 0, 0.03, WHITE, "ftu");
        w.quad([a, low - thick, 0, c, low - thick, 0, b, top, 0, b, top, 0], [0, 0, 1], { ...MIST, part: PART.pane, seed: w.rnd(), use: 2 }, [0, 0, 1, 0, 0.5, 1, 0.5, 1], [ROOM.wide, 0.9]);
        w.face([c, EAVES, -deep], [a, EAVES, -deep], [a, low - thick + 0.02, -deep], [c, low - thick + 0.02, -deep], CREAM);
        w.face([c, low - thick, -deep], [a, low - thick, -deep], [b, top, -deep], [b, top, -deep], CREAM);
      }
      w.solid(0, long, EAVES, low, -deep, 0);
      w.sheet([0, low, 0], [long, low, 0], [long, high - 0.1, 0], [0, high - 0.1, 0]);
      w.sheet([0, low, -deep], [long, low, -deep], [long, high - 0.1, -deep], [0, high - 0.1, -deep]);
    });
    // A bridge joins the upper galleries of the two wings.
    const y = BASE_Y + STOREY;
    const [a, b, c, d] = [FAR_WING.x1, SIDE_WING.front - ROOM.gallery, FAR_WING.front - ROOM.gallery, FAR_WING.front];
    w.block(a, b, y - 0.2, y, c, d, WHITE, "fbu", TERRAZZO, AQUA);
    w.quad([a, y, d, b, y, d, b, y, c, a, y, c], [0, 1, 0], TERRAZZO, [0, 0, 2, 0, 2, 1.6, 0, 1.6]);
    w.at(b, y, c + 0.1, 2, () => rail(w, 0.05, b - a - 0.05, 0, 0, [TEAL]));
    w.at(a, y, d - 0.1, 0, () => rail(w, 0.05, b - a - 0.05, 0, 0, [SUN]));
    // Blocks close the gap between the wings at the back wall.
    w.at(b + 1.6, BASE_Y, 52.2, 2, () => {
      for (const turn of [0, 2]) w.at(turn ? 11 * BLOCK : 0, 0, 0, turn, () => w.breeze(0, 11 * BLOCK, 0, 8 * BLOCK, 0.05, { ...paint("#ccc9bf", 0.1, PART.breeze), use: 0, seed: 0.4 }));
      w.box(-0.05, 11 * BLOCK + 0.05, 8 * BLOCK, 8 * BLOCK + 0.09, -0.1, 0.1, WHITE, "fblrtu");
      w.box(-0.05, 11 * BLOCK, -PLINTH, 0, -0.08, 0.08, WHITE, "fbt");
      w.solid(-0.05, 11 * BLOCK, -PLINTH, 8 * BLOCK + 0.09, -0.1, 0.1);
    });
  }

  private *sideWing(): Generator<void> {
    const { w } = this;
    const { z0, front, rooms, deep } = SIDE_WING;
    const long = rooms * ROOM.wide;
    yield* this.inFrame(this.wing({ rooms, deep, wall: CREAM, ends: BRICK, back: CREAM, shift: 3, first: 9 }), front, BASE_Y, z0, 3);
    w.at(front, BASE_Y, z0, 3, () => {
      // Two roofs that rise from one valley like the wings of a butterfly.
      const thick = 0.16;
      const [valley, low] = [-3.4, EAVES + 0.24];
      const [out, back] = [ROOM.gallery + 1.05, -deep - 0.75];
      const [hf, hb] = [low + (out - valley) * 0.2, low + (valley - back) * 0.21];
      const [a, b] = [-0.85, long + 0.9];
      w.plate([a, hf, out], [a, low, valley], [b, hf, out], [b, low, valley], thick, COATED, AQUA, WHITE, "ab");
      w.plate([a, low, valley], [a, hb, back], [b, low, valley], [b, hb, back], thick, COATED, AQUA, WHITE, "ab");
      w.tube([[a, hf - thick / 2, out + 0.035], [b, hf - thick / 2, out + 0.035]], 0.026, 6, NEON.teal);
      w.tube([[a - 0.035, low - thick / 2, valley], [a - 0.035, hf - thick / 2, out + 0.03]], 0.026, 6, NEON.teal);
      w.tube([[a - 0.035, hb - thick / 2, back], [a - 0.035, low - thick / 2, valley]], 0.026, 6, NEON.teal);
      const at = (z: number): number => (z > valley ? low + (z - valley) * 0.2 : low + (valley - z) * 0.21) - thick;
      // A band of glass between the wall and the roof.
      for (let i = 0; i < rooms; i++) {
        pane(w, i * ROOM.wide + 0.05, (i + 1) * ROOM.wide - 0.05, EAVES + 0.06, at(0) + 0.03, 0, 2);
        w.box(i * ROOM.wide - 0.05, i * ROOM.wide + 0.05, EAVES, at(0), -0.02, 0.03, WHITE, "flr");
      }
      w.box(0, long, EAVES, EAVES + 0.06, 0, 0.05, WHITE, "ftu");
      w.box(0, long, EAVES, at(-deep) + 0.02, -deep, -deep, CREAM, "b");
      for (const [x, side] of [[0, -1], [long + 0.36, 1]] as const) {
        const w0 = [x, EAVES - (side > 0 ? 0 : 0.01), 0] as const;
        const [p, q, r, s] = [w0, [x, EAVES, -deep], [x, at(-deep), -deep], [x, at(valley), valley]] as const;
        const front_ = [x, at(0), 0] as const;
        if (side < 0) {
          w.face(q, [x, EAVES, valley], s, r, CREAM);
          w.face([x, EAVES, valley], p, front_, s, CREAM);
        } else {
          w.face([x, EAVES, valley], q, r, s, BRICK);
          w.face(p, [x, EAVES, valley], s, front_, BRICK);
        }
        w.sheet(q, [x, EAVES, valley], s, r);
        w.sheet([x, EAVES, valley], p, front_, s);
      }
      w.solid(0, long, EAVES, low - 0.1, -deep, 0);
      const end = long + 0.36;
      w.box(long, end, EAVES + 0.4, at(0), -deep, 0, BRICK, "f");
      w.box(long, end, EAVES + 0.4, at(-deep), -deep, 0, BRICK, "b");
      w.sheet([0, EAVES, 0], [end, EAVES, 0], [end, at(0), 0], [0, at(0), 0]);
      w.sheet([0, EAVES, -deep], [end, EAVES, -deep], [end, at(-deep), -deep], [0, at(-deep), -deep]);
      for (const x of [3.2, 11.4, 19.6]) roofCooler(w, x, at(-6.3) + thick - 0.12, -6.3, 0.02);
      for (const x of [6.8, 8.1, 15.2, 16.5, 23.3]) w.tube([[x, at(-6.9), -6.9], [x, at(-6.9) + 0.75, -6.9]], 0.06, 7, ALU);
      // The end that looks at our balcony carries a picture of glass tiles.
      w.at(0, 0, 0, 3, () => {
        w.box(-deep, 0, -PLINTH, EAVES, 0, 0, CREAM, "f");
        w.solid(-deep - 0.1, 0, -PLINTH, 0.35, 0, 0.3);
        const [u0, u1, y0, y1] = [-deep + 0.7, -0.7, 0.75, 5.05];
        w.lit(-deep / 2, 0.4, 1.6, 170, () => {
          w.quad([u0, y0, 0.06, u1, y0, 0.06, u1, y1, 0.06, u0, y1, 0.06], [0, 0, 1], { ...TILES, code: 1 }, [0, 0, u1 - u0, 0, u1 - u0, y1 - y0, 0, y1 - y0]);
          for (const [e, f, g, h] of [[u0 - 0.09, u1 + 0.09, y0 - 0.09, y0], [u0 - 0.09, u1 + 0.09, y1, y1 + 0.09], [u0 - 0.09, u0, y0, y1], [u1, u1 + 0.09, y0, y1]]) w.box(e, f, g, h, 0, 0.1, WHITE, "flrtu");
          w.box(-deep, 0, -PLINTH, 0.35, 0, 0.3, LEDGE, "flrt");
        });
      });
    });
  }

  /** Runs a generator step by step in a frame of its own. */
  private *inFrame(steps: Generator<void>, x: number, y: number, z: number, turn: number): Generator<void> {
    for (let done = false; !done; ) {
      this.w.at(x, y, z, turn, () => (done = steps.next().done === true));
      yield;
    }
  }

  /** Four floors of flats with balconies, and a glass house on their roof. */
  private *tall(): Generator<void> {
    const { w } = this;
    const { x0, x1, z0, z1, floors } = TALL;
    const [wide, deep] = [x1 - x0, z1 - z0];
    const top = floors * STOREY;
    w.solid(x0, x1, STREET_Y, BASE_Y + top, z0, z1);
    const slab = (long: number): void => {
      // A little higher than the slabs of the balconies, whose faces would share its planes.
      for (let j = 1; j <= floors; j++) w.box(-0.02, long + 0.02, j * STOREY - 0.21, j * STOREY + 0.006, 0, 0.07, WHITE, "ftu");
    };
    const flat = (from: number, y: number, k: number, lit: boolean): void => {
      const long = 4.1;
      w.at(from, y, 0, 0, () =>
        w.on(0, () =>
          w.lit(long / 2, 2.45, 0.7, lit ? 30 : 0, () =>
            w.under(STOREY - 0.2, 1.35, () => {
              w.pierced(0, 2.75, 0, STOREY - 0.2, 0, BRICK, [[0.35, 2.55]], 0.02, 2.2);
              glazed(w, 0.35, 2.55, 0.02, 2.2, 0, 2);
              w.pierced(2.75, long, 0, STOREY - 0.2, 0, TEAL_BRICK, [[2.98, 3.72]], 0.95, 2.2);
              glazed(w, 2.98, 3.72, 0.95, 2.2, 0, 1);
              const colors = [PANELS[(k * 5) % 8], PANELS[(k * 5 + 3) % 8], PANELS[(k * 5 + 1) % 8]];
              balcony(w, 0.08, long - 0.08, 0, 0, 1.35, { panels: colors, lit, chair: w.rnd() < 0.7 ? [SUN, CORAL, WHITE][k % 3] : null, planter: w.rnd() < 0.75 });
            }),
          ),
        ),
      );
    };
    const window = (from: number, y: number, long: number, accent: Paint): void => {
      w.at(from, y, 0, 0, () =>
        w.on(0, () => {
          w.pierced(0, long, 0, STOREY - 0.2, 0, BRICK, [[0.45, long - 0.45]], 0.86, 2.2);
          glazed(w, 0.45, long - 0.45, 0.86, 2.2, 0, 3);
          w.box(0.45, long - 0.45, 0.08, 0.78, 0, 0.03, accent, "flrtu");
          // A shelf over the window keeps the sun out.
          w.box(0.3, long - 0.3, 2.26, 2.32, 0, 0.55, WHITE, "flrtu");
        }),
      );
    };

    // Toward the balcony: two rows of balconies, and the stairs behind breeze blocks near the road.
    w.at(x1, BASE_Y, z0, 2, () => {
      for (let j = 0; j < floors; j++)
        for (let k = 0; k < 2; k++) {
          if (j === 0) w.wall(k * 4.35, (k + 1) * 4.35, -PLINTH, STOREY - 0.2, 0, BRICK);
          else flat(0.25 + k * 4.1, j * STOREY, j * 2 + k, (j + k) % 3 !== 1);
        }
      // Two balconies stand a hand apart: too narrow for the drone to turn.
      for (let j = 1; j < floors; j++) w.solid(4.25, 4.45, j * STOREY - 0.2, j * STOREY + 1.06, 0, 1.3);
      w.wall(0, 0.25, -PLINTH, top, 0.004, BRICK);
      w.wall(8.45, 9, -PLINTH, top, 0, BRICK);
      slab(9);
    });
    yield;
    this.stairTower();
    yield;
    // The side at the court.
    w.at(x1, BASE_Y, z1, 1, () => {
      for (let j = 0; j < floors; j++) {
        for (let k = 0; k < 2; k++) window(0.15 + k * 3.95, j * STOREY, 3.95, [TEAL, SUN, MIST][(j + k) % 3]);
        if (j > 0) flat(8.05, j * STOREY, j * 3 + 1, j !== 2);
        else {
          w.wall(8.05, 12.15, 0, STOREY, 0, TEAL_BRICK);
          door(w, 9.1, 0, { ...CORAL, part: PART.door }, null, 1);
          label(w, "LINENS", 9.16, 2.24, 0.022, 0.8, SIGN_PLATE);
        }
      }
      w.box(0, deep, -PLINTH, 0, 0, 0.04, WHITE, "ft");
      w.wall(0, 0.15, 0, top, 0, BRICK);
      w.wall(12.15, deep, 0, top, 0, BRICK);
      slab(deep);
      // Cold drinks and ice for the guests.
      w.lit(3.6, 2.2, 1.6, 40, () => {
        machine(w, 2.4, 0, 0.02, "ICE", TEAL);
        machine(w, 3.75, 0, 0.02, "SODA", CORAL);
      });
      w.solid(3.35, 3.75, 0, 1.85, 0, 0.74);
    });
    yield;
    // The side at the road.
    w.at(x0, BASE_Y, z0, 3, () => {
      w.lit(3.4, 0.4, 1.4, 90, () => w.block(2.9, 3.8, -PLINTH, top + 0.5, 0, 0.3, LEDGE, "flrt"));
      for (let j = 0; j < floors; j++) for (let k = 0; k < 2; k++) window(4 + k * 4.05, j * STOREY, 4.05, [SUN, TEAL, CORAL][(j * 2 + k) % 3]);
      w.box(0, deep, -PLINTH, 0, 0, 0.04, WHITE, "ft");
      w.wall(3.8, 4, 0, top, 0, BRICK);
      w.wall(12.1, deep, 0, top, 0, BRICK);
      slab(deep);
    });
    // The back.
    w.at(x0, BASE_Y, z1, 0, () => {
      w.lit(wide / 2, 2.3, 0.7, 120, () => {
        w.box(0, wide, -PLINTH, 0.9, 0, 0, TEAL_BRICK, "f");
        w.box(0, wide, 0.9, top, 0, 0, CREAM, "f");
        w.ball(wide / 2, 2.3, 0.1, 0.09, GLOBE, 8, 5);
      });
      slab(wide);
      for (let j = 0; j < floors; j++)
        for (const x of [0.9, 2.6, 5.9, 9.2, 10.9]) {
          const y = j * STOREY;
          pane(w, x, x + 0.8, y + 1.45, y + 2.1, 0.012, w.rnd() < 0.45 ? 2 : 0);
          for (const [a, b, c, d] of [[-0.06, 0.86, 1.38, 1.45], [-0.06, 0.86, 2.1, 2.16], [-0.06, 0, 1.45, 2.1], [0.8, 0.86, 1.45, 2.1]]) w.box(x + a, x + b, y + c, y + d, 0, 0.05, WHITE, "flrtu");
        }
      for (const x of [4.3, 8.1]) w.tube([[x, -PLINTH, 0.1], [x, top, 0.1]], 0.055, 6, ALU);
      for (let j = 1; j < floors; j++) w.quad([7.1, j * STOREY + 1.6, 0.02, 7.6, j * STOREY + 1.6, 0.02, 7.6, j * STOREY + 1.95, 0.02, 7.1, j * STOREY + 1.95, 0.02], [0, 0, 1], GRILLE, [0, 0, 0.5, 0, 0.5, 0.35, 0, 0.35]);
    });
    yield;
    this.terrace(BASE_Y + top);
  }

  /** Stairs behind a screen of breeze blocks, lit from inside, around the corner at the road. */
  private stairTower(): void {
    const { w } = this;
    const { x1, z0, floors } = TALL;
    const [blocks, u0, out] = [13, 8.96, 0.9];
    const wide = blocks * BLOCK;
    const top = floors * STOREY + 0.95;
    w.at(x1 - u0, BASE_Y, z0 - out, 2, () => {
      w.box(0, wide, -PLINTH, 0, -wide, 0.05, WHITE, "flr");
      screenWall(w, blocks, floors, STOREY, 120);
      w.box(0, wide, floors * STOREY, top, -0.02, 0, WHITE, "f");
      w.at(wide, 0, 0, 1, () => {
        screenWall(w, blocks, floors, STOREY, 95);
        w.box(0, wide, floors * STOREY, top, -0.02, 0, WHITE, "f");
      });
      w.box(0, wide, floors * STOREY, top, -wide, 0, WHITE, "lb");
      w.box(-0.02, 0, -PLINTH, floors * STOREY, -out, 0.05, WHITE, "fl");
      w.box(wide - 0.05, wide + 0.05, -PLINTH, top, -0.05, 0.05, WHITE, "flr");
      w.box(wide - 0.45, wide + 0.05, -PLINTH, top, -wide - 0.05, -wide + 0.02, WHITE, "brl");
      w.solid(-0.02, wide + 0.05, -PLINTH, top, -wide - 0.05, 0.05);
      floatingRoof(w, -0.5, wide + 0.55, top + 0.12, -wide - 0.5, 0.75, 0.14);
      w.box(0.1, wide - 0.1, top, top + 0.12, -wide + 0.1, -0.1, MIST, "flrb");
      w.solid(0.1, wide - 0.1, top - 0.02, top + 0.14, -wide + 0.1, -0.1);
    });
  }

  /** The roof of the tall part: a terrace with shade, and a house of glass under folds. */
  private terrace(y: number): void {
    const { w } = this;
    const { x0, x1, z0, z1 } = TALL;
    const [a, b] = [x0 - 0.2, x1 + 0.2];
    w.block(a, b, y - 0.02, y + 0.12, z0 - 0.2, z1 + 0.2, WHITE, "fblru", TERRAZZO, AQUA);
    const floor = y + 0.12;
    w.quad([a, floor, z1 + 0.2, b, floor, z1 + 0.2, b, floor, z0 - 0.2, a, floor, z0 - 0.2], [0, 1, 0], TERRAZZO, [0, 0, b - a, 0, b - a, 12, 0, 12]);
    const front = 46.6;
    w.on(floor, () => {
      w.at(b - 0.12, floor, z0 - 0.08, 2, () => rail(w, 0, 8.55, 0, 0, [TEAL, WHITE, SUN, TEAL, MIST]));
      w.at(b - 0.12, floor, front + 0.1, 1, () => rail(w, 0, front - z0 + 0.18, 0, 0, [WHITE, TEAL, CORAL, WHITE]));
      w.at(a + 0.12, floor, 43.1, 3, () => rail(w, 0, front - 43, 0, 0, [TEAL, WHITE]));
      w.lit(13.4, floor + 2.2, 43.4, 60, () => {
        parasol(w, 15.2, floor, 42.2, 1.25, CORAL);
        lounger(w, 14.35, floor, 42.2, 2, TEAL, null);
        lounger(w, 16.0, floor, 42.2, 2, SUN, CORAL);
        pergola(w, 9.2, 12.4, floor, 41.8, 44.4);
        shellChair(w, 10.1, floor, 43.2, 2.3, CORAL);
        shellChair(w, 11.6, floor, 43.2, 1.7, WHITE);
        for (const [x, z] of [[16.9, 45.7], [13.1, 40.4], [6.2, 45.6]] as const) {
          pot(w, x, floor, z, 0.26);
          swords(w, x, floor + 0.24, z, 0.75, 20, LEAF);
        }
        for (const x of [9.3, 12.3]) w.ball(x, floor + 2.24, 41.9, 0.09, GLOBE, 8, 6);
      });
    });
    // The glass house looks at the balcony.
    const high = 2.62;
    const [folds, low, ridge] = [4, high + 0.14, high + 0.82];
    const [l, r] = [x1 - 0.3, x0 + 0.3];
    const wide = l - r;
    w.solid(r, l, floor, floor + high, front, z1 - 0.2);
    w.at(l, floor, front, 2, () => {
      const step = wide / folds;
      const back = front - z1 + 0.2;
      w.lit(wide / 2, 2.3, 1.2, 60, () =>
        w.under(high, 2.4, () => {
          for (let i = 0; i < folds; i++) {
            pane(w, i * step + 0.05, (i + 1) * step - 0.05, 0.05, high, 0, i === 1 ? 2 : 1);
            w.box(i * step - 0.05, i * step + 0.05, 0, high, -0.02, 0.06, WHITE, "flr");
            w.box((i + 0.5) * step - 0.025, (i + 0.5) * step + 0.025, 0, high, 0, 0.04, ALU, "flr");
          }
        }),
      );
      w.box(0, wide, high, low, -0.02, 0.05, WHITE, "ftu");
      const thick = 0.12;
      for (let i = 0; i < folds; i++) {
        const [p, q, s] = [i * step, (i + 0.5) * step, (i + 1) * step];
        w.quad([p, low - thick, 0, s, low - thick, 0, q, ridge - thick, 0, q, ridge - thick, 0], [0, 0, 1], { ...MIST, part: PART.pane, seed: w.rnd(), use: 1 }, [0, 0, 1, 0, 0.5, 1, 0.5, 1], [step, 0.7]);
        w.face([s, high, back], [p, high, back], [q, ridge - thick, back], [q, ridge - thick, back], CREAM);
      }
      w.box(0, wide, 0, high + 0.05, back, back, CREAM, "b");
      w.box(0, wide, 0, low, back, 0, BRICK, "l");
      w.box(0, wide, 0, low, back, 0, LEDGE, "r");
      foldedRoof(w, -0.45, wide + 0.45, folds, low, ridge, back - 0.45, 2.3, thick, 0.5);
      foldLight(w, -0.45, wide + 0.45, folds, low, ridge, 2.3, thick, 0.5, NEON.sun);
      w.sheet([0, high, 0], [wide, high, 0], [wide, ridge, 0], [0, ridge, 0]);
      w.sheet([0, high, back], [wide, high, back], [wide, ridge, back], [0, ridge, back]);
      for (const x of [0, wide]) w.sheet([x, high, 0], [x, high, back], [x, low + 0.1, back], [x, low + 0.1, 0]);
      for (let i = 0; i < folds; i++) ceilingStar(w, (i + 0.5) * step, ridge - thick - 0.1, 1.2, false);
    });
  }

  /** A box of glass, and before it a folded roof over the drive. */
  private lobby(): void {
    const { w } = this;
    const { x0, x1, z0, z1, high } = LOBBY;
    const { folds, low, high: ridge } = CANOPY;
    const glass: Paint = { ...MIST, part: PART.lobby };
    w.solid(x0, x1, STREET_Y, BASE_Y + low, z0, z1);
    w.at(x1, BASE_Y, z0, 2, () => {
      const [wide, deep] = [x1 - x0, z1 - z0];
      w.box(-0.1, wide + 0.1, -PLINTH, 0, -deep, 0.12, WHITE, "flr", TERRAZZO);
      const front = (long: number, posts: number): void => {
        w.quad([0, 0, 0, long, 0, 0, long, high, 0, 0, high, 0], [0, 0, 1], glass, [0, 0, long, 0, long, high, 0, high]);
        for (let i = 0; i <= posts; i++) w.box((i * long) / posts - 0.04, (i * long) / posts + 0.04, 0, high, -0.02, 0.07, WHITE, "flr");
        w.box(0, long, 0, 0.08, 0, 0.06, ALU, "ft");
        w.box(0, long, high, low + 0.02, -0.02, 0.05, WHITE, "ftu");
      };
      front(wide, 5);
      w.at(0, 0, -deep, 3, () => front(deep, 2));
      w.at(wide, 0, 0, 1, () => front(deep, 2));
      // The way in, with the word over it.
      w.box(3.72, 5.08, 2.2, 2.3, 0, 0.09, ALU, "ftulr");
      for (const x of [4.36, 4.44]) w.box(x - 0.015, x + 0.015, 0.75, 1.35, 0.03, 0.1, STEEL, "flrtu");
      neonWord(w, "OFFICE", 4.4 - widthOf("OFFICE", 0.36) / 2, 2.42, 0.09, 0.36, 0.022, NEON.coral);
      // The folds.
      const [u0, u1] = [x1 - CANOPY.x1, x1 - CANOPY.x0];
      const [back, out] = [z0 - CANOPY.z1, z0 - CANOPY.z0 - 0.7];
      const thick = 0.13;
      w.lit(wide / 2, 2.4, 4.4, 130, () => {
        foldedRoof(w, u0, u1, folds, low, ridge, back, out, thick, 0.7);
        const step = (u1 - u0) / folds;
        for (const u of [u0 + 0.1, u0 + 2 * step, u1 - 0.1]) w.block(u - 0.07, u + 0.07, -PLINTH, low - 0.05, out - 1.3, out - 0.75, WHITE, "fblr");
        for (let i = 0; i < folds; i++)
          for (const v of [2, 5]) ceilingStar(w, u0 + (i + 0.5) * step, ridge - thick - 0.1, v, true);
        for (let i = 0; i < folds; i++) {
          const [p, q, s] = [u0 + i * step, u0 + (i + 0.5) * step, u0 + (i + 1) * step];
          for (const [z, turn] of [[0, 1], [back, -1]] as const) {
            const [e, f] = turn > 0 ? [p, s] : [s, p];
            w.quad([e, low - thick, z, f, low - thick, z, q, ridge - thick, z, q, ridge - thick, z], [0, 0, turn], turn > 0 ? { ...glass, code: 1 } : CREAM, [0, 0, step, 0, step / 2, 1, step / 2, 1]);
          }
        }
        w.sheet([u0, low, 0], [u1, low, 0], [u1, ridge, 0], [u0, ridge, 0]);
        w.sheet([u0, low, back], [u1, low, back], [u1, ridge, back], [u0, ridge, back]);
      });
      foldLight(w, u0, u1, folds, low, ridge, out, thick, 0.7, NEON.teal);
    });
    // A low piece joins the lobby and the house, under the first balconies.
    w.block(9, 17.2, STREET_Y, BASE_Y + STOREY - 0.24, z1, TALL.z0, TEAL_BRICK, "lr", COATED);
    w.quad([9, BASE_Y + STOREY - 0.24, TALL.z0, 17.2, BASE_Y + STOREY - 0.24, TALL.z0, 17.2, BASE_Y + STOREY - 0.24, z1, 9, BASE_Y + STOREY - 0.24, z1], [0, 1, 0], COATED, [0, 0, 8.2, 0, 8.2, 2.1, 0, 2.1]);
  }

  /** A slab of stone with the five letters, and a star of rods on its top. */
  private sign(): void {
    const { w } = this;
    const { x, z, half, thick, top, star, ray } = SIGN;
    for (const [turn, out] of [[2, -1], [0, 1]] as const) {
      // Lamps in the ground graze the stone.
      w.lit(x, STREET_Y + 0.4, z + out * 1.5, 150, () => w.at(x, STREET_Y, z, turn, () => w.box(-half, half, 0, top, -thick, thick, LEDGE, "f")));
      w.at(x, STREET_Y, z + out * (thick + 0.22), turn, () => {
        [..."MOTEL"].forEach((letter, i) => {
          const y = top - 0.55 - (i + 1) * 1.44;
          const aside = i % 2 ? 0.16 : -0.16;
          const [l, r] = [aside - 0.76, aside + 0.76];
          const of = [TEAL, SUN, CORAL][i % 3];
          w.box(l, r, y + 0.03, y + 1.41, -0.24, 0, of, "flrtu");
          for (const [a, b, c, d] of [[l, r, 0.03, 0.09], [l, r, 1.35, 1.41], [l, l + 0.06, 0.09, 1.35], [r - 0.06, r, 0.09, 1.35]]) w.box(a, b, y + c, y + d, 0, 0.05, WHITE, "flrtu");
          plateLetter(w, letter, aside - 0.33, y + 0.23, 0, 0.98, 0.21, 0.06, WHITE);
          neonWord(w, letter, aside - 0.33, y + 0.23, 0.1, 0.98, 0.026, NEON.white);
        });
        const word = (text: string, y: number, high: number, of: Paint): void => neonWord(w, text, -widthOf(text, high) / 2, y, -0.17, high, 0.017, of);
        w.box(-0.8, 0.8, 4.28, 5.72, -0.22, -0.185, BOARD, "flrtu");
        word("VACANCY", 5.27, 0.21, NEON.coral);
        word("POOL", 4.54, 0.41, NEON.teal);
      });
    }
    for (const [a, b] of [[x - half, z], [x + half, z]] as const) {
      const side = Math.sign(a - x);
      w.lit(a + side, STREET_Y + 0.4, b, 60, () => w.at(a, STREET_Y, b, side > 0 ? 1 : 3, () => w.box(-thick, thick, 0, top, 0, 0, LEDGE, "f")));
      w.tube([[a + side * 0.035, STREET_Y + 0.6, b], [a + side * 0.035, STREET_Y + top - 0.1, b]], 0.026, 6, NEON.teal);
    }
    w.box(x - half - 0.06, x + half + 0.06, STREET_Y + top, STREET_Y + top + 0.09, z - thick - 0.06, z + thick + 0.06, WHITE);
    w.solid(x - half - 0.05, x + half + 0.05, STREET_Y, STREET_Y + top + 0.09, z - thick, z + thick);
    w.solid(x - 0.92, x + 0.92, STREET_Y + 5.85, STREET_Y + top - 0.5, z - thick - 0.3, z + thick + 0.3);

    const y = STREET_Y + star;
    w.tube([[x, STREET_Y + top, z], [x, y, z]], 0.045, 8, STEEL);
    const rods = 34;
    for (let k = 0; k < rods; k++) {
      // Steps of the golden angle spread the rods over a ball.
      const up = 1 - (2 * (k + 0.5)) / rods;
      const flat = Math.sqrt(1 - up * up);
      const [dx, dz] = [Math.cos(k * 2.39996) * flat, Math.sin(k * 2.39996) * flat];
      const long = ray * [1, 0.62, 0.8][k % 3];
      const at = (r: number): [number, number, number] => [x + dx * r, y + up * r, z + dz * r];
      w.tube([at(0.15), at(long)], 0.02, 4, k % 3 === 1 ? NEON.coral : NEON.sun, 0.012);
      if (k % 3 !== 1) {
        const [a, b, c] = at(long);
        w.ball(a, b, c, 0.05, GLOBE, 6, 4);
      }
    }
    w.ball(x, y, z, 0.24, GLOBE, 14, 9);
    // The drone meets the star as one round thing.
    const r = ray * 0.72;
    const p = (i: number, k: number): [number, number, number] => {
      const [a, b] = [(i / 4) * Math.PI, (k / 8) * Math.PI * 2];
      return [x + Math.sin(a) * Math.cos(b) * r, y + Math.cos(a) * r, z + Math.sin(a) * Math.sin(b) * r];
    };
    for (let i = 0; i < 4; i++) for (let k = 0; k < 8; k++) w.sheet(p(i, k), p(i, k + 1), p(i + 1, k + 1), p(i + 1, k));
  }

  /** Stairs with solid sides from the court to the upper gallery. */
  private stairs(): void {
    const { w } = this;
    const { x0, x1, z0, z1, steps } = STAIR;
    const landing = BASE_Y + STOREY;
    const [rise, run] = [STOREY / steps, (z1 - z0) / (steps - 1)];
    w.lit(x0 - 0.6, BASE_Y + 2.4, 42.4, 50, () => {
      for (let i = 0; i < steps - 1; i++) {
        const [y, z] = [BASE_Y + (i + 1) * rise, z0 + i * run];
        const end = i === steps - 2 ? z1 : z + run;
        w.quad([x1, y - rise, z, x0, y - rise, z, x0, y, z, x1, y, z], [0, 0, -1], i % 2 ? TEAL : WHITE, [0, 0, x1 - x0, 0, x1 - x0, rise, 0, rise]);
        w.quad([x0, y, end, x1, y, end, x1, y, z, x0, y, z], [0, 1, 0], TERRAZZO, [0, 0, x1 - x0, 0, x1 - x0, run, 0, run]);
        for (const [x, side] of [[x0, -1], [x1, 1]] as const) {
          const [e, f] = side < 0 ? [z, end] : [end, z];
          w.quad([x, STREET_Y, e, x, STREET_Y, f, x, y, f, x, y, e], [side, 0, 0], TEAL_BRICK, [e, 0, f, 0, f, y - STREET_Y, e, y - STREET_Y]);
        }
        if (i % 3 === 2) w.solid(x0, x1, STREET_Y, y - rise, z - 2 * run, end);
      }
      // A rail with one sloping panel on each side.
      for (const x of [x0 + 0.05, x1 - 0.05]) {
        const [a, b] = [[x, BASE_Y + rise + 0.95, z0 + 0.05] as const, [x, landing + 0.98, z1] as const];
        w.tube([a, b], 0.03, 6, STEEL);
        for (const t of [0, 0.25, 0.5, 0.75, 1]) {
          const [y, z] = [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
          w.box(x - 0.016, x + 0.016, y - 0.95, y, z - 0.016, z + 0.016, STEEL, "fblr");
        }
        const [y0, y1] = [a[1], b[1]];
        for (const side of [-1, 1]) {
          const q = [[x + side * 0.01, y0 - 0.8, a[2]], [x + side * 0.01, y1 - 0.8, b[2]], [x + side * 0.01, y1 - 0.13, b[2]], [x + side * 0.01, y0 - 0.13, a[2]]] as const;
          if (side < 0) w.face(q[0], q[1], q[2], q[3], CORAL);
          else w.face(q[1], q[0], q[3], q[2], CORAL);
        }
        w.sheet([x, y0 - 1, a[2]], [x, y1 - 1, b[2]], [x, y1, b[2]], [x, y0, a[2]]);
      }
    });
    // The landing, over a closed store.
    const [c, d] = [z1, FAR_WING.front];
    w.block(x0, FAR_WING.x0 - 0.36, STREET_Y, landing - 0.2, c, d, TEAL_BRICK, "flb");
    w.block(x0 - 0.04, FAR_WING.x0 - 0.3, landing - 0.2, landing, c, d + 0.04, WHITE, "fblru", TERRAZZO, AQUA);
    w.quad([x0 - 0.04, landing + 0.001, d + 0.04, FAR_WING.x0 - 0.3, landing + 0.001, d + 0.04, FAR_WING.x0 - 0.3, landing + 0.001, c, x0 - 0.04, landing + 0.001, c], [0, 1, 0], TERRAZZO, [0, 0, 1.2, 0, 1.2, 1.6, 0, 1.6]);
    w.at(x0, landing, c, 3, () => rail(w, 0.05, d - c - 0.02, 0, -0.04, [SUN]));
    w.at(x0, landing, d - 0.04, 0, () => rail(w, 0.05, FAR_WING.x0 - 0.42 - x0, 0, 0, [TEAL]));
  }

  *build(): Generator<void> {
    yield* this.farWing();
    yield* this.sideWing();
    yield* this.tall();
    this.lobby();
    yield;
    this.sign();
    this.stairs();
    yield;
    yield* drawGarden(this.w);
  }
}
